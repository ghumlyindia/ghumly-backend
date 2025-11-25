// models/Agency.js
const mongoose = require('mongoose');
const { TRAVEL_THEMES } = require('../constants/travelThemes');

const agencySchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Agency name is required'],
    trim: true,
    minLength: [2, 'Agency name must be at least 2 characters'],
    maxLength: [100, 'Agency name cannot exceed 100 characters']
  },
  logo: {
    url: String,
    publicId: String // Cloudinary public ID for deletion
  },
  contactInfo: {
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      match: [/^[6-9]\d{9}$/, 'Please enter a valid Indian phone number']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
    },
    address: {
      street: String,
      city: String,
      state: String,
      pincode: {
        type: String,
        match: [/^\d{6}$/, 'Please enter a valid 6-digit pincode']
      }
    }
  },
  instagramLink: {
    type: String,
    validate: {
      validator: function(v) {
        return !v || /^https:\/\/(www\.)?instagram\.com\/[a-zA-Z0-9._]+\/?$/.test(v);
      },
      message: 'Please enter a valid Instagram URL'
    }
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  cityLocation: {
    type: String,
    required: [true, 'City location is required'],
    trim: true
  },
  description: {
    type: String,
    maxLength: [1000, 'Description cannot exceed 1000 characters'],
    trim: true
  },
  gallery: [{
    url: {
      type: String,
      required: true
    },
    publicId: String,
    caption: String
  }],
  adminNotes: {
    type: String,
    maxLength: [500, 'Admin notes cannot exceed 500 characters']
  },
  tourTypes: {
    type: [{
      type: String,
      enum: TRAVEL_THEMES,
      trim: true
    }],
    default: []
  },
  primaryTourType: {
    type: String,
    enum: TRAVEL_THEMES,
    trim: true
  },
  isFeatured: {
    type: Boolean,
    default: false,
    index: true
  },
  featureOrder: {
    type: Number,
    default: 0,
    index: true
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'pending'],
    default: 'pending'
  },
  createdBy: {
    type: String,
    default: 'admin' // Later can be linked to admin user ID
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

// Virtual for past tours count (will be populated later when tour model is created)
agencySchema.virtual('pastToursCount', {
  ref: 'Tour',
  localField: '_id',
  foreignField: 'agency',
  count: true
});

// Index for faster queries
agencySchema.index({ name: 1 });
agencySchema.index({ cityLocation: 1 });
agencySchema.index({ isVerified: 1 });
agencySchema.index({ status: 1 });
agencySchema.index({ isFeatured: 1, featureOrder: 1 });
agencySchema.index({ primaryTourType: 1 });
agencySchema.index({ tourTypes: 1 });

module.exports = mongoose.model('Agency', agencySchema);
