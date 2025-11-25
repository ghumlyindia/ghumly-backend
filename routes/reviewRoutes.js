// routes/reviewRoutes.js
const express = require('express');
const router = express.Router();
const {
    createReview,
    getTourReviews,
    getAgencyReviews,
    getMyReviews,
    updateReview,
    deleteReview,
    getAllReviews,
    checkCanReview
} = require('../controllers/reviewController');
const { protect, authorize } = require('../middleware/auth');

// Public routes
router.get('/tour/:tourId', getTourReviews);
router.get('/agency/:agencyId', getAgencyReviews);

// Protected routes
router.use(protect);

router.get('/my-reviews', getMyReviews);
router.get('/check/:bookingId', checkCanReview);
router.post('/', createReview);
router.put('/:id', updateReview);
router.delete('/:id', deleteReview);

// Admin routes
router.get('/', authorize('admin'), getAllReviews);

module.exports = router;

