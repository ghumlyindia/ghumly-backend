// controllers/reviewController.js
const Review = require('../models/Review');
const Booking = require('../models/Booking');
const TourPackage = require('../models/TourPackage');
const Agency = require('../models/Agency');

/**
 * Helper function to calculate and update average rating
 */
const updateAverageRating = async (tourPackageId = null, agencyId = null) => {
    try {
        const reviews = await Review.find({
            status: 'active',
            ...(tourPackageId ? { tourPackage: tourPackageId } : {}),
            ...(agencyId ? { agency: agencyId } : {})
        });

        if (reviews.length === 0) {
            const avgRating = 0;
            const totalReviews = 0;
            
            if (tourPackageId) {
                await TourPackage.findByIdAndUpdate(tourPackageId, {
                    averageRating: avgRating,
                    totalReviews: totalReviews
                });
            }
            if (agencyId) {
                await Agency.findByIdAndUpdate(agencyId, {
                    averageRating: avgRating,
                    totalReviews: totalReviews
                });
            }
            return;
        }

        const totalRating = reviews.reduce((sum, review) => sum + review.rating, 0);
        const avgRating = (totalRating / reviews.length).toFixed(1);
        const totalReviews = reviews.length;

        if (tourPackageId) {
            await TourPackage.findByIdAndUpdate(tourPackageId, {
                averageRating: parseFloat(avgRating),
                totalReviews: totalReviews
            });
        }
        if (agencyId) {
            await Agency.findByIdAndUpdate(agencyId, {
                averageRating: parseFloat(avgRating),
                totalReviews: totalReviews
            });
        }
    } catch (error) {
        console.error('Error updating average rating:', error);
    }
};

/**
 * @desc    Create a new review
 * @route   POST /api/reviews
 * @access  Private
 */
exports.createReview = async (req, res) => {
    try {
        const { bookingId, rating, reviewText, reviewType } = req.body;
        const userId = req.user.id;

        // Validation
        if (!bookingId || !rating || !reviewType) {
            return res.status(400).json({
                success: false,
                message: 'Please provide booking ID, rating, and review type (tour or agency)'
            });
        }

        if (rating < 1 || rating > 5) {
            return res.status(400).json({
                success: false,
                message: 'Rating must be between 1 and 5'
            });
        }

        // Find the booking
        const booking = await Booking.findById(bookingId)
            .populate('tourPackage');

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        // Check if booking belongs to the user
        if (booking.user.toString() !== userId) {
            return res.status(403).json({
                success: false,
                message: 'You can only review your own bookings'
            });
        }

        // Check if booking is confirmed (payment completed)
        if (booking.status !== 'confirmed') {
            return res.status(400).json({
                success: false,
                message: 'You can only review confirmed bookings'
            });
        }

        // Check if review already exists for this booking
        const existingReview = await Review.findOne({
            user: userId,
            booking: bookingId,
            ...(reviewType === 'tour' ? { tourPackage: booking.tourPackage._id } : { agency: booking.tourPackage.agency })
        });

        if (existingReview) {
            return res.status(400).json({
                success: false,
                message: 'You have already reviewed this booking'
            });
        }

        // Create review
        const reviewData = {
            user: userId,
            booking: bookingId,
            rating: parseInt(rating),
            reviewText: reviewText || '',
            status: 'active'
        };

        if (reviewType === 'tour') {
            reviewData.tourPackage = booking.tourPackage._id;
        } else if (reviewType === 'agency') {
            reviewData.agency = booking.tourPackage.agency;
        } else {
            return res.status(400).json({
                success: false,
                message: 'Invalid review type. Must be "tour" or "agency"'
            });
        }

        const review = new Review(reviewData);
        await review.save();

        // Populate user info for response
        await review.populate('user', 'name email');

        // Update average ratings
        if (reviewType === 'tour') {
            await updateAverageRating(booking.tourPackage._id, null);
        } else {
            await updateAverageRating(null, booking.tourPackage.agency);
        }

        res.status(201).json({
            success: true,
            message: 'Review created successfully',
            data: review
        });
    } catch (error) {
        console.error('Create review error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating review',
            error: error.message
        });
    }
};

/**
 * @desc    Get reviews for a tour package
 * @route   GET /api/reviews/tour/:tourId
 * @access  Public
 */
exports.getTourReviews = async (req, res) => {
    try {
        const { tourId } = req.params;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        const reviews = await Review.find({
            tourPackage: tourId,
            status: 'active'
        })
        .populate('user', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

        const total = await Review.countDocuments({
            tourPackage: tourId,
            status: 'active'
        });

        res.json({
            success: true,
            data: reviews,
            pagination: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error('Get tour reviews error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching reviews',
            error: error.message
        });
    }
};

/**
 * @desc    Get reviews for an agency
 * @route   GET /api/reviews/agency/:agencyId
 * @access  Public
 */
exports.getAgencyReviews = async (req, res) => {
    try {
        const { agencyId } = req.params;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        const reviews = await Review.find({
            agency: agencyId,
            status: 'active'
        })
        .populate('user', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

        const total = await Review.countDocuments({
            agency: agencyId,
            status: 'active'
        });

        res.json({
            success: true,
            data: reviews,
            pagination: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error('Get agency reviews error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching reviews',
            error: error.message
        });
    }
};

/**
 * @desc    Get user's reviews
 * @route   GET /api/reviews/my-reviews
 * @access  Private
 */
exports.getMyReviews = async (req, res) => {
    try {
        const userId = req.user.id;
        const reviews = await Review.find({ user: userId })
            .populate('tourPackage', 'title')
            .populate('agency', 'name')
            .populate('booking', 'bookingDate status')
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            data: reviews
        });
    } catch (error) {
        console.error('Get my reviews error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching reviews',
            error: error.message
        });
    }
};

/**
 * @desc    Update a review
 * @route   PUT /api/reviews/:id
 * @access  Private
 */
exports.updateReview = async (req, res) => {
    try {
        const { id } = req.params;
        const { rating, reviewText } = req.body;
        const userId = req.user.id;

        const review = await Review.findById(id);

        if (!review) {
            return res.status(404).json({
                success: false,
                message: 'Review not found'
            });
        }

        // Check if review belongs to user
        if (review.user.toString() !== userId) {
            return res.status(403).json({
                success: false,
                message: 'You can only update your own reviews'
            });
        }

        // Update review
        if (rating !== undefined) {
            if (rating < 1 || rating > 5) {
                return res.status(400).json({
                    success: false,
                    message: 'Rating must be between 1 and 5'
                });
            }
            review.rating = parseInt(rating);
        }

        if (reviewText !== undefined) {
            review.reviewText = reviewText;
        }

        await review.save();
        await review.populate('user', 'name email');

        // Update average ratings
        if (review.tourPackage) {
            await updateAverageRating(review.tourPackage, null);
        }
        if (review.agency) {
            await updateAverageRating(null, review.agency);
        }

        res.json({
            success: true,
            message: 'Review updated successfully',
            data: review
        });
    } catch (error) {
        console.error('Update review error:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating review',
            error: error.message
        });
    }
};

/**
 * @desc    Delete a review
 * @route   DELETE /api/reviews/:id
 * @access  Private
 */
exports.deleteReview = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const review = await Review.findById(id);

        if (!review) {
            return res.status(404).json({
                success: false,
                message: 'Review not found'
            });
        }

        // Check if review belongs to user or user is admin
        if (review.user.toString() !== userId && req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'You can only delete your own reviews'
            });
        }

        const tourPackageId = review.tourPackage;
        const agencyId = review.agency;

        // Soft delete
        review.status = 'deleted';
        await review.save();

        // Update average ratings
        if (tourPackageId) {
            await updateAverageRating(tourPackageId, null);
        }
        if (agencyId) {
            await updateAverageRating(null, agencyId);
        }

        res.json({
            success: true,
            message: 'Review deleted successfully'
        });
    } catch (error) {
        console.error('Delete review error:', error);
        res.status(500).json({
            success: false,
            message: 'Error deleting review',
            error: error.message
        });
    }
};

/**
 * @desc    Get all reviews (Admin only)
 * @route   GET /api/reviews
 * @access  Private/Admin
 */
exports.getAllReviews = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const skip = (page - 1) * limit;
        const status = req.query.status || 'active';

        const query = {};
        if (status !== 'all') {
            query.status = status;
        }

        const reviews = await Review.find(query)
            .populate('user', 'name email')
            .populate('tourPackage', 'title')
            .populate('agency', 'name')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);

        const total = await Review.countDocuments(query);

        res.json({
            success: true,
            data: reviews,
            pagination: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error('Get all reviews error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching reviews',
            error: error.message
        });
    }
};

/**
 * @desc    Check if user can review a booking
 * @route   GET /api/reviews/check/:bookingId
 * @access  Private
 */
exports.checkCanReview = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const userId = req.user.id;

        const booking = await Booking.findById(bookingId)
            .populate('tourPackage');

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        if (booking.user.toString() !== userId) {
            return res.status(403).json({
                success: false,
                canReview: false,
                message: 'This is not your booking'
            });
        }

        if (booking.status !== 'confirmed') {
            return res.json({
                success: true,
                canReview: false,
                message: 'Booking must be confirmed to review'
            });
        }

        // Check if user has already reviewed this booking
        const existingTourReview = await Review.findOne({
            user: userId,
            booking: bookingId,
            tourPackage: booking.tourPackage._id,
            status: 'active'
        });

        const existingAgencyReview = await Review.findOne({
            user: userId,
            booking: bookingId,
            agency: booking.tourPackage.agency,
            status: 'active'
        });

        res.json({
            success: true,
            canReview: true,
            hasReviewedTour: !!existingTourReview,
            hasReviewedAgency: !!existingAgencyReview,
            booking: {
                id: booking._id,
                tourPackage: {
                    id: booking.tourPackage._id,
                    title: booking.tourPackage.title
                },
                agency: {
                    id: booking.tourPackage.agency
                }
            }
        });
    } catch (error) {
        console.error('Check can review error:', error);
        res.status(500).json({
            success: false,
            message: 'Error checking review eligibility',
            error: error.message
        });
    }
};

