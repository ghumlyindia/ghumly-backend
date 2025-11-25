// models/DestinationCategory.js
const mongoose = require('mongoose');
const { TRAVEL_THEMES } = require('../constants/travelThemes');

const destinationCategorySchema = new mongoose.Schema({
  parentRegion: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'DestinationRegion',
    required: true
  },
  categoryName: {
    type: String,
    required: [true, 'Category name is required'],
    trim: true,
    maxlength: [100, 'Category name cannot exceed 100 characters']
  },
  categoryType: {
    type: String,
    required: [true, 'Category type is required'],
    trim: true,
    maxlength: [50, 'Category type cannot exceed 50 characters']
  },
  travelTheme: {
    type: String,
    enum: TRAVEL_THEMES,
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
  highlights: [{
    type: String,
    trim: true,
    maxlength: [100, 'Each highlight cannot exceed 100 characters']
  }],
  bestTimeToVisit: {
    type: String,
    trim: true,
    maxlength: [200, 'Best time to visit cannot exceed 200 characters']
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
  timestamps: true
  // Removed virtuals to prevent serialization issues
});

// Index for better query performance
destinationCategorySchema.index({ categoryName: 1 });
destinationCategorySchema.index({ categoryType: 1 });
destinationCategorySchema.index({ parentRegion: 1 });
destinationCategorySchema.index({ status: 1 });
destinationCategorySchema.index({ travelTheme: 1 });



// Pre-save middleware to ensure unique category names within same parent region
destinationCategorySchema.pre('save', async function(next) {
  if (this.isModified('categoryName') || this.isModified('parentRegion')) {
    const existingCategory = await this.constructor.findOne({
      categoryName: { $regex: new RegExp(`^${this.categoryName}$`, 'i') },
      parentRegion: this.parentRegion,
      _id: { $ne: this._id }
    });
    
    if (existingCategory) {
      const error = new Error('Category name already exists in this region');
      error.name = 'ValidationError';
      return next(error);
    }
  }
  next();
});

module.exports = mongoose.model('DestinationCategory', destinationCategorySchema)