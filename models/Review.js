// models/Review.js
const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'User is required']
    },
    tourPackage: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'TourPackage',
        required: function() {
            return !this.agency; // Either tourPackage or agency must be provided
        }
    },
    agency: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Agency',
        required: function() {
            return !this.tourPackage; // Either tourPackage or agency must be provided
        }
    },
    rating: {
        type: Number,
        required: [true, 'Rating is required'],
        min: [1, 'Rating must be at least 1'],
        max: [5, 'Rating cannot exceed 5']
    },
    reviewText: {
        type: String,
        trim: true,
        maxlength: [1000, 'Review text cannot exceed 1000 characters']
    },
    booking: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Booking',
        required: [true, 'Booking reference is required']
    },
    status: {
        type: String,
        enum: ['active', 'hidden', 'deleted'],
        default: 'active'
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Compound index to ensure one review per user per tour/agency per booking
reviewSchema.index({ user: 1, booking: 1 }, { unique: true });
reviewSchema.index({ tourPackage: 1, status: 1 });
reviewSchema.index({ agency: 1, status: 1 });
reviewSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Review', reviewSchema);

