// models/TourPackage.js
const mongoose = require('mongoose');
const { TRAVEL_THEMES } = require('../constants/travelThemes');

/**
 * Schema for a single day in the tour itinerary.
 */
const ItineraryDaySchema = new mongoose.Schema({
    day: {
        type: Number,
        required: [true, 'Day number is required.']
    },
    title: {
        type: String,
        required: [true, 'Day title is required.'],
        trim: true,
        maxlength: [150, 'Day title cannot exceed 150 characters.']
    },
    accommodation: {
        type: String,
        trim: true,
        maxlength: [200, 'Accommodation details cannot exceed 200 characters.']
    },
    description: {
        type: String,
        trim: true,
        maxlength: [2000, 'Day description cannot exceed 2000 characters.']
    },
    activities: {
        type: [String],
        default: []
    },
    meals: {
        breakfast: { type: Boolean, default: false },
        lunch: { type: Boolean, default: false },
        dinner: { type: Boolean, default: false }
    }
}, { _id: false });

/**
 * Main schema for the tour package.
 */
const TourPackageSchema = new mongoose.Schema({
    title: {
        type: String,
        required: [true, 'Tour title is required.'],
        trim: true,
        maxlength: [200, 'Tour title cannot exceed 200 characters.']
    },
    // The `slug` field and the `pre-save` hook for slugify have been removed.
    agency: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Agency',
        required: [true, 'Agency is required.']
    },
    region: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'DestinationRegion',
        required: [true, 'Region is required.']
    },
    category: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'DestinationCategory',
        required: [true, 'Category is required.']
    },
    primaryTheme: {
        type: String,
        enum: TRAVEL_THEMES,
        trim: true
    },
    travelThemes: {
        type: [{
            type: String,
            enum: TRAVEL_THEMES,
            trim: true
        }],
        default: []
    },
    departureCity: {
        type: String,
        required: [true, 'Departure city is required.'],
        trim: true
    },
    durationDays: {
        type: Number,
        required: [true, 'Duration in days is required.'],
        min: [1, 'Duration must be at least 1 day.']
    },
    durationNights: {
        type: Number,
        min: [0, 'Duration in nights cannot be negative.'],
        default: 0
    },
    startDate: {
        type: Date,
        required: [true, 'Start date is required.']
    },
    endDate: {
        type: Date,
        required: [true, 'End date is required.']
    },
    price: {
        amount: {
            type: Number,
            required: [true, 'Price amount is required.']
        },
        type: {
            type: String,
            enum: ['per_person', 'per_group'],
            required: [true, 'Price type (per_person or per_group) is required.']
        }
    },
    minGroupSize: {
        type: Number,
        default: 1,
        min: 1
    },
    maxGroupSize: {
        type: Number,
        default: 20,
        min: 1
    },
    cancellationPolicy: {
        type: String,
        trim: true
    },
    refundPolicy: {
        type: String,
        trim: true
    },
    highlights: {
        type: [String],
        default: []
    },
    itinerary: [ItineraryDaySchema],
    inclusions: {
        transport: String,
        meals: String,
        other: [String]
    },
    exclusions: {
        type: [String],
        default: []
    },
    mainImage: {
        url: { type: String, required: true },
        publicId: { type: String, required: true }
    },
    galleryImages: [{
        url: { type: String, required: true },
        publicId: { type: String, required: true },
        _id: false
    }],
    isFeatured: {
        type: Boolean,
        default: false
    },
    featureOrder: {
        type: Number,
        default: 0,
        index: true
    },
    accommodationDetails: {
        type: String,
        trim: true
    },
    status: {
        type: String,
        enum: ['active', 'inactive', 'draft'],
        default: 'draft',
        index: true
    },
    averageRating: {
        type: Number,
        default: 0,
        min: 0,
        max: 5
    },
    totalReviews: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Indexes for better query performance
TourPackageSchema.index({ title: 'text', description: 'text' });
TourPackageSchema.index({ agency: 1, region: 1, category: 1 });
TourPackageSchema.index({ startDate: 1, endDate: 1 });
TourPackageSchema.index({ 'price.amount': 1 });
TourPackageSchema.index({ primaryTheme: 1 });
TourPackageSchema.index({ travelThemes: 1 });

module.exports = mongoose.model('TourPackage', TourPackageSchema);