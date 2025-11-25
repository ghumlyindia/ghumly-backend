// models/DestinationRegion.js
const mongoose = require('mongoose');

const destinationRegionSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Region name is required'],
    trim: true,
    maxlength: [100, 'Region name cannot exceed 100 characters']
  },
  regionTag: {
    type: String,
    required: [true, 'Region tag is required'],
    enum: ['North', 'South', 'East', 'West', 'Central', 'Northeast'],
    trim: true
  },
  bannerImage: {
    url: {
      type: String,
      required: [true, 'Banner image URL is required']
    },
    publicId: {
      type: String,
      required: [true, 'Banner image public ID is required']
    }
  },
  description: {
    type: String,
    required: [true, 'Description is required'],
    trim: true,
    maxlength: [1000, 'Description cannot exceed 1000 characters']
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'draft'],
    default: 'active'
  },
  adminNotes: {
    type: String,
    trim: true,
    maxlength: [500, 'Admin notes cannot exceed 500 characters']
  }
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Index for better query performance
destinationRegionSchema.index({ name: 1 });
destinationRegionSchema.index({ regionTag: 1 });
destinationRegionSchema.index({ status: 1 });

// Virtual for formatted creation date - FIXED
destinationRegionSchema.virtual('formattedCreatedAt').get(function() {
  // Add a check to ensure this.createdAt exists before formatting
  if (this.createdAt) {
    return this.createdAt.toLocaleDateString('en-IN');
  }
  return null; // Return null or an empty string if it doesn't exist
});

// Pre-save middleware to ensure unique region names
destinationRegionSchema.pre('save', async function(next) {
  if (this.isModified('name')) {
    const existingRegion = await this.constructor.findOne({
      name: { $regex: new RegExp(`^${this.name}$`, 'i') },
      _id: { $ne: this._id }
    });
    
    if (existingRegion) {
      const error = new Error('Region name already exists');
      error.name = 'ValidationError';
      return next(error);
    }
  }
  next();
});

module.exports = mongoose.model('DestinationRegion', destinationRegionSchema);