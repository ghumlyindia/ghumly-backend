// controllers/bookingController.js
const Booking = require('../models/Booking');
const TourPackage = require('../models/TourPackage');
const User = require('../models/User');
const { sendBookingConfirmationEmail } = require('../utils/email');
const Razorpay = require('razorpay');
const crypto = require('crypto');

// Initialize Razorpay instance
const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
});

/**
 * Create booking order with Razorpay
 * POST /api/bookings/
 * Protected Route
 */
exports.createBookingOrder = async (req, res, next) => {
    try {
        const { tourPackageId, numberOfTravelers } = req.body;
        const userId = req.user.id;

        // Validation
        if (!tourPackageId || !numberOfTravelers) {
            return res.status(400).json({
                success: false,
                message: 'Please provide tour package ID and number of travelers'
            });
        }

        // Find the tour package
        const tourPackage = await TourPackage.findById(tourPackageId)
            .populate('agency', 'name')
            .populate('region', 'name')
            .populate('category', 'name');

        if (!tourPackage) {
            return res.status(404).json({
                success: false,
                message: 'Tour package not found'
            });
        }

        // Check if tour package is active
        if (tourPackage.status !== 'active') {
            return res.status(400).json({
                success: false,
                message: 'This tour package is not available for booking'
            });
        }

        // Check group size limits
        if (numberOfTravelers < tourPackage.minGroupSize || numberOfTravelers > tourPackage.maxGroupSize) {
            return res.status(400).json({
                success: false,
                message: `Group size must be between ${tourPackage.minGroupSize} and ${tourPackage.maxGroupSize} travelers`
            });
        }

        // Calculate total amount - Confirmation fee of ₹21 per traveler (V1)
        const feePerTraveler = 21;
        const totalAmount = feePerTraveler * Number(numberOfTravelers);
        const razorpayAmount = totalAmount * 100; // Convert to paisa

        // Create Razorpay order
        const razorpayOrder = await razorpay.orders.create({
            amount: razorpayAmount,
            currency: 'INR',
            receipt: `booking_${Date.now()}`,
            payment_capture: 1,
            notes: {
                tourPackageId: tourPackageId,
                userId: userId,
                numberOfTravelers: numberOfTravelers
            }
        });

        // Create booking in database
        const booking = new Booking({
            tourPackage: tourPackageId,
            user: userId,
            numberOfTravelers,
            totalAmount,
            status: 'pending',
            paymentDetails: {
                razorpayOrderId: razorpayOrder.id
            }
        });

        await booking.save();

        res.status(201).json({
            success: true,
            message: 'Booking order created successfully',
            bookingId: booking._id,
            razorpayOrderId: razorpayOrder.id,
            amount: totalAmount,
            razorpayKeyId: process.env.RAZORPAY_KEY_ID,
            tourPackage: {
                title: tourPackage.title,
                agency: tourPackage.agency.name,
                mainImage: tourPackage.mainImage
            }
        });

    } catch (error) {
        console.error('Create booking order error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating booking order. Please try again.'
        });
    }
};

/**
 * Verify payment and confirm booking
 * POST /api/bookings/verify-payment
 * Protected Route
 */
exports.verifyPayment = async (req, res, next) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature, bookingId } = req.body;
        const userId = req.user.id;

        // Validation
        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !bookingId) {
            return res.status(400).json({
                success: false,
                message: 'Missing required payment verification parameters'
            });
        }

        // Generate expected signature
        const body = razorpay_order_id + "|" + razorpay_payment_id;
        const expectedSignature = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
            .update(body.toString())
            .digest('hex');

        // Verify signature
        if (expectedSignature !== razorpay_signature) {
            return res.status(400).json({
                success: false,
                message: 'Payment verification failed. Invalid signature.'
            });
        }

        // Find the booking
        const booking = await Booking.findById(bookingId)
            .populate('tourPackage', 'title agency startDate durationDays durationNights')
            .populate({
                path: 'tourPackage',
                populate: {
                    path: 'agency',
                    select: 'name'
                }
            });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        // Verify booking belongs to the authenticated user
        if (booking.user.toString() !== userId) {
            return res.status(403).json({
                success: false,
                message: 'Unauthorized access to booking'
            });
        }

        // Check if booking is already confirmed
        if (booking.status === 'confirmed') {
            return res.status(400).json({
                success: false,
                message: 'Booking is already confirmed'
            });
        }

        // Update booking with payment details
        booking.status = 'confirmed';
        booking.paymentDetails.razorpayPaymentId = razorpay_payment_id;
        booking.paymentDetails.razorpaySignature = razorpay_signature;
        booking.paymentDetails.paymentDate = new Date();

        await booking.save();

        // Add booking to user's booking history
        const user = await User.findById(userId);
        if (user && !user.bookingHistory.includes(bookingId)) {
            user.bookingHistory.push(bookingId);
            await user.save();
        }

        // Send booking confirmation email - Fire and forget to avoid delaying response
        if (user) {
            const bookingDetails = {
                bookingId: booking._id,
                tourTitle: booking.tourPackage?.title || 'Tour Package',
                agency: booking.tourPackage?.agency?.name || 'Ghumly Agency',
                startDate: booking.tourPackage?.startDate,
                totalAmount: booking.totalAmount,
                duration: `${booking.tourPackage?.durationDays || 0} days, ${booking.tourPackage?.durationNights || 0} nights`
            };

            sendBookingConfirmationEmail(
                user.email,
                user.name,
                bookingDetails
            ).catch(emailError => {
                console.error('Error sending confirmation email in background:', emailError);
            });
        } else {
            console.warn(`User ${userId} not found, skipping confirmation email.`);
        }

        res.status(200).json({
            success: true,
            message: 'Payment verified and booking confirmed successfully!',
            booking: {
                id: booking._id,
                status: booking.status,
                paymentDate: booking.paymentDetails.paymentDate,
                tourPackage: {
                    title: booking.tourPackage.title,
                    agency: booking.tourPackage.agency.name
                },
                numberOfTravelers: booking.numberOfTravelers,
                totalAmount: booking.totalAmount
            }
        });

    } catch (error) {
        console.error('Payment verification error:', error);
        res.status(500).json({
            success: false,
            message: 'Error verifying payment. Please contact support.'
        });
    }
};

/**
 * Get user's bookings
 * GET /api/bookings/my-bookings
 * Protected Route
 */
exports.getMyBookings = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        // Find user's bookings with pagination
        const bookings = await Booking.find({ user: userId })
            .populate({
                path: 'tourPackage',
                select: 'title mainImage price agency startDate endDate durationDays durationNights region category',
                populate: [
                    { path: 'agency', select: 'name logo' },
                    { path: 'region', select: 'name' },
                    { path: 'category', select: 'name' }
                ]
            })
            .sort({ bookingDate: -1 })
            .skip(skip)
            .limit(limit);

        // Get total count for pagination
        const totalBookings = await Booking.countDocuments({ user: userId });

        res.status(200).json({
            success: true,
            count: bookings.length,
            totalBookings,
            totalPages: Math.ceil(totalBookings / limit),
            currentPage: page,
            bookings
        });

    } catch (error) {
        console.error('Get my bookings error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching your bookings'
        });
    }
};

/**
 * Get all bookings (Admin route)
 * GET /api/bookings/
 * Protected Route - Future: Admin only
 */
exports.getAllBookings = async (req, res, next) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const skip = (page - 1) * limit;
        const status = req.query.status;

        // Build query
        let query = {};
        if (status && ['pending', 'confirmed', 'cancelled'].includes(status)) {
            query.status = status;
        }

        // Find all bookings with pagination
        const bookings = await Booking.find(query)
            .populate({
                path: 'user',
                select: 'name email phone'
            })
            .populate({
                path: 'tourPackage',
                select: 'title agency startDate endDate price',
                populate: {
                    path: 'agency',
                    select: 'name'
                }
            })
            .sort({ bookingDate: -1 })
            .skip(skip)
            .limit(limit);

        // Get total count
        const totalBookings = await Booking.countDocuments(query);

        // Get booking statistics
        const stats = await Booking.aggregate([
            {
                $group: {
                    _id: '$status',
                    count: { $sum: 1 },
                    totalRevenue: { $sum: '$totalAmount' }
                }
            }
        ]);

        res.status(200).json({
            success: true,
            count: bookings.length,
            totalBookings,
            totalPages: Math.ceil(totalBookings / limit),
            currentPage: page,
            stats,
            bookings
        });

    } catch (error) {
        console.error('Get all bookings error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching bookings'
        });
    }
};

/**
 * Get booking by ID
 * GET /api/bookings/:id
 * Protected Route
 */
exports.getBookingById = async (req, res, next) => {
    try {
        const bookingId = req.params.id;
        const userId = req.user.id;

        const booking = await Booking.findById(bookingId)
            .populate({
                path: 'user',
                select: 'name email phone'
            })
            .populate({
                path: 'tourPackage',
                populate: {
                    path: 'agency region category',
                    select: 'name'
                }
            });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        // Check if user can access this booking (either owns it or is admin)
        if (booking.user._id.toString() !== userId) {
            // For now, allow any authenticated user to view
            // In future, add admin check here
        }

        res.status(200).json({
            success: true,
            booking
        });

    } catch (error) {
        console.error('Get booking by ID error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching booking details'
        });
    }
};

/**
 * Cancel booking
 * PUT /api/bookings/:id/cancel
 * Protected Route
 */
exports.cancelBooking = async (req, res, next) => {
    try {
        const bookingId = req.params.id;
        const userId = req.user.id;

        const booking = await Booking.findById(bookingId);

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        // Verify booking belongs to user
        if (booking.user.toString() !== userId) {
            return res.status(403).json({
                success: false,
                message: 'Unauthorized to cancel this booking'
            });
        }

        // Check if booking can be cancelled
        if (booking.status === 'cancelled') {
            return res.status(400).json({
                success: false,
                message: 'Booking is already cancelled'
            });
        }

        // Update booking status
        booking.status = 'cancelled';
        await booking.save();

        res.status(200).json({
            success: true,
            message: 'Booking cancelled successfully',
            booking: {
                id: booking._id,
                status: booking.status
            }
        });

    } catch (error) {
        console.error('Cancel booking error:', error);
        res.status(500).json({
            success: false,
            message: 'Error cancelling booking'
        });
    }
};

/**
 * Delete booking (Admin only)
 * DELETE /api/bookings/:id
 * Protected Route - Admin only
 */
exports.deleteBooking = async (req, res, next) => {
    try {
        const bookingId = req.params.id;

        const booking = await Booking.findById(bookingId);

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        // Delete the booking
        await Booking.findByIdAndDelete(bookingId);

        res.status(200).json({
            success: true,
            message: 'Booking deleted successfully'
        });

    } catch (error) {
        console.error('Delete booking error:', error);
        res.status(500).json({
            success: false,
            message: 'Error deleting booking',
            error: error.message
        });
    }
};