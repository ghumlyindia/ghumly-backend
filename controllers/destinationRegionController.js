// controllers/destinationRegionController.js
const DestinationRegion = require('../models/DestinationRegion');
const { uploadToCloudinary, deleteFromCloudinary } = require('../utils/cloudinaryUtils');

// @desc    Get all destination regions
// @route   GET /api/destination-regions
// @access  Public
const getAllDestinationRegions = async (req, res, next) => {
  try {
    const { status, regionTag, page = 1, limit = 10 } = req.query;

    // Build filter object
    const filter = {};
    if (status) filter.status = status;
    if (regionTag) filter.regionTag = regionTag;

    // Calculate skip value for pagination
    const skip = (page - 1) * limit;

    // Get regions with pagination
    const regions = await DestinationRegion.find(filter)
      .sort({ order: 1, createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Get total count for pagination
    const totalRegions = await DestinationRegion.countDocuments(filter);
    const totalPages = Math.ceil(totalRegions / limit);

    res.status(200).json({
      success: true,
      data: regions,
      pagination: {
        currentPage: parseInt(page),
        totalPages,
        totalRegions,
        hasNext: page < totalPages,
        hasPrev: page > 1
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single destination region by ID
// @route   GET /api/destination-regions/:id
// @access  Public
const getDestinationRegionById = async (req, res, next) => {
  try {
    const region = await DestinationRegion.findById(req.params.id);

    if (!region) {
      return res.status(404).json({
        success: false,
        message: 'Destination region not found'
      });
    }

    res.status(200).json({
      success: true,
      data: region
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create new destination region
// @route   POST /api/destination-regions
// @access  Private (Admin)
const createDestinationRegion = async (req, res, next) => {
  try {
    const { name, regionTag, description, status, adminNotes, order } = req.body;

    // Check if banner image is uploaded
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Banner image is required'
      });
    }

    // Upload banner image to Cloudinary
    const bannerImageResult = await uploadToCloudinary(req.file, 'ghumly/destination-regions');

    // Create new destination region
    const newRegion = new DestinationRegion({
      name,
      regionTag,
      bannerImage: {
        url: bannerImageResult.secure_url,
        publicId: bannerImageResult.public_id
      },
      description,
      status: status || 'active',
      adminNotes,
      order: order || 9999
    });

    const savedRegion = await newRegion.save();

    res.status(201).json({
      success: true,
      message: 'Destination region created successfully',
      data: savedRegion
    });
  } catch (error) {
    // If there's an error after uploading to Cloudinary, clean up
    if (req.file && req.bannerImageResult) {
      await deleteFromCloudinary(req.bannerImageResult.public_id);
    }
    next(error);
  }
};

// @desc    Update destination region
// @route   PUT /api/destination-regions/:id
// @access  Private (Admin)
const updateDestinationRegion = async (req, res, next) => {
  try {
    const { name, regionTag, description, status, adminNotes, order } = req.body;

    // Find existing region
    const existingRegion = await DestinationRegion.findById(req.params.id);
    if (!existingRegion) {
      return res.status(404).json({
        success: false,
        message: 'Destination region not found'
      });
    }

    // Prepare update data
    const updateData = {
      name: name || existingRegion.name,
      regionTag: regionTag || existingRegion.regionTag,
      description: description || existingRegion.description,
      status: status || existingRegion.status,
      adminNotes: adminNotes !== undefined ? adminNotes : existingRegion.adminNotes,
      order: order !== undefined ? order : existingRegion.order
    };

    // Handle banner image update
    if (req.file) {
      // Delete old image from Cloudinary
      if (existingRegion.bannerImage.publicId) {
        await deleteFromCloudinary(existingRegion.bannerImage.publicId);
      }

      // Upload new image
      const bannerImageResult = await uploadToCloudinary(req.file, 'ghumly/destination-regions');
      updateData.bannerImage = {
        url: bannerImageResult.secure_url,
        publicId: bannerImageResult.public_id
      };
    }

    // Update the region
    const updatedRegion = await DestinationRegion.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Destination region updated successfully',
      data: updatedRegion
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete destination region
// @route   DELETE /api/destination-regions/:id
// @access  Private (Admin)
const deleteDestinationRegion = async (req, res, next) => {
  try {
    const region = await DestinationRegion.findById(req.params.id);

    if (!region) {
      return res.status(404).json({
        success: false,
        message: 'Destination region not found'
      });
    }

    // Delete banner image from Cloudinary
    if (region.bannerImage.publicId) {
      await deleteFromCloudinary(region.bannerImage.publicId);
    }

    // Delete the region
    await DestinationRegion.findByIdAndDelete(req.params.id);

    res.status(200).json({
      success: true,
      message: 'Destination region deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get regions by tag
// @route   GET /api/destination-regions/tag/:regionTag
// @access  Public
const getRegionsByTag = async (req, res, next) => {
  try {
    const { regionTag } = req.params;
    const { status = 'active' } = req.query;

    const regions = await DestinationRegion.find({
      regionTag: regionTag,
      status: status
    }).sort({ name: 1 });

    res.status(200).json({
      success: true,
      data: regions,
      count: regions.length
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update region status
// @route   PATCH /api/destination-regions/:id/status
// @access  Private (Admin)
const updateRegionStatus = async (req, res, next) => {
  try {
    const { status } = req.body;

    if (!['active', 'inactive', 'draft'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Must be active, inactive, or draft'
      });
    }

    const updatedRegion = await DestinationRegion.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    );

    if (!updatedRegion) {
      return res.status(404).json({
        success: false,
        message: 'Destination region not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Region status updated successfully',
      data: updatedRegion
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllDestinationRegions,
  getDestinationRegionById,
  createDestinationRegion,
  updateDestinationRegion,
  deleteDestinationRegion,
  getRegionsByTag,
  updateRegionStatus
};