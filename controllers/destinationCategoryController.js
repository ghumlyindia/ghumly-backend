// controllers/destinationCategoryController.js - ENHANCED
const DestinationCategory = require('../models/DestinationCategory');
const { uploadToCloudinary, deleteFromCloudinary } = require('../utils/cloudinaryUtils');

// @desc    Get all destination categories
// @route   GET /api/destination-categories
// @access  Public
const getAllDestinationCategories = async (req, res, next) => {
  try {
    const { status, categoryType, parentRegion, travelTheme, page = 1, limit = 10 } = req.query;
    
    // Build filter object
    const filter = {};
    if (status) filter.status = status;
    if (categoryType) filter.categoryType = categoryType;
    if (parentRegion) filter.parentRegion = parentRegion;
    if (travelTheme) filter.travelTheme = travelTheme;

    // Calculate skip value for pagination
    const skip = (page - 1) * limit;

    // Get categories with pagination and populate parent region
    const categories = await DestinationCategory.find(filter)
      .populate('parentRegion', 'name regionTag')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .lean(); // Use lean() for better performance

    // Get total count for pagination
    const totalCategories = await DestinationCategory.countDocuments(filter);
    const totalPages = Math.ceil(totalCategories / limit);

    res.status(200).json({
      success: true,
      data: categories,
      pagination: {
        currentPage: parseInt(page),
        totalPages,
        totalCategories,
        hasNext: page < totalPages,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    console.error('Get all categories error:', error);
    next(error);
  }
};

// @desc    Get single destination category by ID
// @route   GET /api/destination-categories/:id
// @access  Public
const getDestinationCategoryById = async (req, res, next) => {
  try {
    const category = await DestinationCategory.findById(req.params.id)
      .populate('parentRegion', 'name regionTag description')
      .lean();

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Destination category not found'
      });
    }

    res.status(200).json({
      success: true,
      data: category
    });
  } catch (error) {
    console.error('Get category by ID error:', error);
    next(error);
  }
};

// @desc    Create new destination category
// @route   POST /api/destination-categories
// @access  Private (Admin)
const createDestinationCategory = async (req, res, next) => {
  let uploadedImageResult = null;
  
  try {
    console.log('Creating category with data:', req.body);
    
    const { 
      parentRegion, 
      categoryName, 
      categoryType, 
      description, 
      highlights, 
      bestTimeToVisit, 
      status, 
      adminNotes,
      travelTheme 
    } = req.body;

    // Validate required fields
    if (!parentRegion || !categoryName || !categoryType || !description) {
      return res.status(400).json({
        success: false,
        message: 'parentRegion, categoryName, categoryType, and description are required fields'
      });
    }

    // Check if banner image is uploaded
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Banner image is required'
      });
    }

    // Upload banner image to Cloudinary
    try {
      console.log('Uploading image to Cloudinary...');
      uploadedImageResult = await uploadToCloudinary(req.file, 'ghumly/destination-categories');
      console.log('Image uploaded successfully:', uploadedImageResult.public_id);
    } catch (uploadError) {
      console.error('Cloudinary upload error:', uploadError);
      return res.status(500).json({
        success: false,
        message: 'Failed to upload banner image. Please try again.'
      });
    }

    // Parse highlights if it's a string
    let parsedHighlights = [];
    if (highlights) {
      try {
        if (typeof highlights === 'string') {
          parsedHighlights = highlights.split(',').map(h => h.trim()).filter(h => h.length > 0);
        } else if (Array.isArray(highlights)) {
          parsedHighlights = highlights.map(h => String(h).trim()).filter(h => h.length > 0);
        }
      } catch (parseError) {
        console.error('Error parsing highlights:', parseError);
        parsedHighlights = [];
      }
    }

    // Create new destination category
    const categoryData = {
      parentRegion,
      categoryName: categoryName.trim(),
      categoryType: categoryType.trim(),
      bannerImage: {
        url: uploadedImageResult.secure_url,
        publicId: uploadedImageResult.public_id
      },
      description: description.trim(),
      highlights: parsedHighlights,
      status: status || 'active'
    };

    if (travelTheme) {
      categoryData.travelTheme = travelTheme;
    }

    // Add optional fields only if they exist
    if (bestTimeToVisit && bestTimeToVisit.trim()) {
      categoryData.bestTimeToVisit = bestTimeToVisit.trim();
    }
    
    if (adminNotes && adminNotes.trim()) {
      categoryData.adminNotes = adminNotes.trim();
    }

    console.log('Creating category with data:', categoryData);
    const newCategory = new DestinationCategory(categoryData);
    const savedCategory = await newCategory.save();
    console.log('Category saved successfully with ID:', savedCategory._id);
    
    // Get the saved category with populated data using plain object
    const populatedCategory = await DestinationCategory.findById(savedCategory._id)
      .populate('parentRegion', 'name regionTag')
      .lean(); // Use lean() to get plain object

    console.log('Sending success response');
    res.status(201).json({
      success: true,
      message: 'Destination category created successfully',
      data: populatedCategory
    });

  } catch (error) {
    console.error('Create category error:', error);
    
    // Clean up uploaded image if there's an error after upload
    if (uploadedImageResult && uploadedImageResult.public_id) {
      try {
        console.log('Cleaning up uploaded image...');
        await deleteFromCloudinary(uploadedImageResult.public_id);
      } catch (cleanupError) {
        console.error('Failed to cleanup uploaded image:', cleanupError);
      }
    }
    
    // Send a more specific error response
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        error: error.message
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Failed to create category',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
};

// @desc    Update destination category
// @route   PUT /api/destination-categories/:id
// @access  Private (Admin)
const updateDestinationCategory = async (req, res, next) => {
  let uploadedImageResult = null;
  
  try {
    console.log('Updating category ID:', req.params.id);
    
    const { 
      parentRegion, 
      categoryName, 
      categoryType, 
      description, 
      highlights, 
      bestTimeToVisit, 
      status, 
      adminNotes,
      travelTheme 
    } = req.body;
    
    // Find existing category
    const existingCategory = await DestinationCategory.findById(req.params.id).lean();
    if (!existingCategory) {
      return res.status(404).json({
        success: false,
        message: 'Destination category not found'
      });
    }

    // Parse highlights if provided
    let parsedHighlights = existingCategory.highlights;
    if (highlights !== undefined) {
      if (typeof highlights === 'string') {
        parsedHighlights = highlights.split(',').map(h => h.trim()).filter(h => h.length > 0);
      } else if (Array.isArray(highlights)) {
        parsedHighlights = highlights.map(h => String(h).trim()).filter(h => h.length > 0);
      }
    }

    // Prepare update data
    const updateData = {
      parentRegion: parentRegion || existingCategory.parentRegion,
      categoryName: categoryName ? categoryName.trim() : existingCategory.categoryName,
      categoryType: categoryType ? categoryType.trim() : existingCategory.categoryType,
      description: description ? description.trim() : existingCategory.description,
      highlights: parsedHighlights,
      bestTimeToVisit: bestTimeToVisit !== undefined ? bestTimeToVisit : existingCategory.bestTimeToVisit,
      status: status || existingCategory.status,
      adminNotes: adminNotes !== undefined ? adminNotes : existingCategory.adminNotes,
      travelTheme: travelTheme !== undefined ? travelTheme : existingCategory.travelTheme
    };

    // Handle banner image update
    if (req.file) {
      try {
        console.log('Uploading new image...');
        // Upload new image first
        uploadedImageResult = await uploadToCloudinary(req.file, 'ghumly/destination-categories');
        
        // Delete old image from Cloudinary only after successful upload
        if (existingCategory.bannerImage && existingCategory.bannerImage.publicId) {
          await deleteFromCloudinary(existingCategory.bannerImage.publicId);
        }

        updateData.bannerImage = {
          url: uploadedImageResult.secure_url,
          publicId: uploadedImageResult.public_id
        };
      } catch (uploadError) {
        console.error('Image upload error:', uploadError);
        return res.status(500).json({
          success: false,
          message: 'Failed to upload new banner image'
        });
      }
    }

    // Update the category and get plain object
    const updatedCategory = await DestinationCategory.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    )
    .populate('parentRegion', 'name regionTag')
    .lean(); // Use lean() to get plain object

    console.log('Category updated successfully');
    res.status(200).json({
      success: true,
      message: 'Destination category updated successfully',
      data: updatedCategory
    });
  } catch (error) {
    console.error('Update category error:', error);
    
    // Clean up uploaded image if there's an error after upload
    if (uploadedImageResult && uploadedImageResult.public_id) {
      try {
        await deleteFromCloudinary(uploadedImageResult.public_id);
      } catch (cleanupError) {
        console.error('Failed to cleanup uploaded image:', cleanupError);
      }
    }
    
    // Send specific error response
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        error: error.message
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Failed to update category',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
};

// @desc    Delete destination category
// @route   DELETE /api/destination-categories/:id
// @access  Private (Admin)
const deleteDestinationCategory = async (req, res, next) => {
  try {
    const category = await DestinationCategory.findById(req.params.id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Destination category not found'
      });
    }

    // Delete banner image from Cloudinary
    if (category.bannerImage && category.bannerImage.publicId) {
      try {
        await deleteFromCloudinary(category.bannerImage.publicId);
      } catch (cloudinaryError) {
        console.error('Failed to delete image from Cloudinary:', cloudinaryError);
        // Continue with deletion even if Cloudinary deletion fails
      }
    }

    // Delete the category
    await DestinationCategory.findByIdAndDelete(req.params.id);

    res.status(200).json({
      success: true,
      message: 'Destination category deleted successfully'
    });
  } catch (error) {
    console.error('Delete category error:', error);
    next(error);
  }
};

// @desc    Get categories by parent region
// @route   GET /api/destination-categories/region/:regionId
// @access  Public
const getCategoriesByRegion = async (req, res, next) => {
  try {
    const { regionId } = req.params;
    const { status = 'active', travelTheme } = req.query;

    const categories = await DestinationCategory.find({ 
      parentRegion: regionId,
      status: status,
      ...(travelTheme ? { travelTheme } : {})
    })
    .populate('parentRegion', 'name regionTag')
    .sort({ categoryName: 1 })
    .lean();

    res.status(200).json({
      success: true,
      data: categories,
      count: categories.length
    });
  } catch (error) {
    console.error('Get categories by region error:', error);
    next(error);
  }
};

// @desc    Get categories by type
// @route   GET /api/destination-categories/type/:categoryType
// @access  Public
const getCategoriesByType = async (req, res, next) => {
  try {
    const { categoryType } = req.params;
    const { status = 'active' } = req.query;

    const categories = await DestinationCategory.find({ 
      categoryType: categoryType,
      status: status
    })
    .populate('parentRegion', 'name regionTag')
    .sort({ categoryName: 1 })
    .lean();

    res.status(200).json({
      success: true,
      data: categories,
      count: categories.length
    });
  } catch (error) {
    console.error('Get categories by type error:', error);
    next(error);
  }
};

// @desc    Update category status
// @route   PATCH /api/destination-categories/:id/status
// @access  Private (Admin)
const updateCategoryStatus = async (req, res, next) => {
  try {
    const { status } = req.body;

    if (!['active', 'inactive', 'draft'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Must be active, inactive, or draft'
      });
    }

    const updatedCategory = await DestinationCategory.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    )
    .populate('parentRegion', 'name regionTag')
    .lean(); // Use lean() to get plain object

    if (!updatedCategory) {
      return res.status(404).json({
        success: false,
        message: 'Destination category not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Category status updated successfully',
      data: updatedCategory
    });
  } catch (error) {
    console.error('Update status error:', error);
    
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        error: error.message
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Failed to update status',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
};

module.exports = {
  getAllDestinationCategories,
  getDestinationCategoryById,
  createDestinationCategory,
  updateDestinationCategory,
  deleteDestinationCategory,
  getCategoriesByRegion,
  getCategoriesByType,
  updateCategoryStatus
};
