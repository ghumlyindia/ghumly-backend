// routes/bookingRoutes.js
const express = require('express');
const router = express.Router();
const {
    createBookingOrder,
    verifyPayment,
    getMyBookings,
    getAllBookings,
    getBookingById,
    cancelBooking,
    deleteBooking
} = require('../controllers/bookingController');
const { protect, authorize } = require('../middleware/auth');

// All routes are protected - require authentication
router.use(protect);

// POST /api/bookings/ - Create booking order
router.post('/', createBookingOrder);

// POST /api/bookings/verify-payment - Verify payment and confirm booking
router.post('/verify-payment', verifyPayment);

// GET /api/bookings/my-bookings - Get user's bookings
router.get('/my-bookings', getMyBookings);

// GET /api/bookings/:id - Get specific booking by ID
router.get('/:id', getBookingById);

// PUT /api/bookings/:id/cancel - Cancel a booking
router.put('/:id/cancel', cancelBooking);

// GET /api/bookings/ - Get all bookings (Admin only)
router.get('/', authorize('admin'), getAllBookings);

// DELETE /api/bookings/:id - Delete booking (Admin only)
router.delete('/:id', authorize('admin'), deleteBooking);

module.exports = router;