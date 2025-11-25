// models/Booking.js
const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
    tourPackage: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'TourPackage',
        required: [true, 'Tour package is required']
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'User is required']
    },
    bookingDate: {
        type: Date,
        default: Date.now
    },
    numberOfTravelers: {
        type: Number,
        required: [true, 'Number of travelers is required'],
        min: [1, 'At least 1 traveler is required']
    },
    totalAmount: {
        type: Number,
        required: [true, 'Total amount is required']
    },
    status: {
        type: String,
        enum: ['pending', 'confirmed', 'cancelled'],
        default: 'pending'
    },
    paymentDetails: {
        razorpayOrderId: {
            type: String
        },
        razorpayPaymentId: {
            type: String
        },
        razorpaySignature: {
            type: String
        },
        paymentDate: {
            type: Date
        }
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Indexes for better query performance
bookingSchema.index({ user: 1, bookingDate: -1 });
bookingSchema.index({ tourPackage: 1 });
bookingSchema.index({ status: 1 });

module.exports = mongoose.model('Booking', bookingSchema);