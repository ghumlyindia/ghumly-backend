// controllers/agencyController.js 
const Agency = require('../models/Agency');
const { validationResult } = require('express-validator');
const { uploadToCloudinary, deleteFromCloudinary } = require('../utils/cloudinaryUtils');

// Helper function to parse nested form data
const parseFormData = (body) => {
  console.log('Raw form data:', JSON.stringify(body, null, 2));
  
  // Helper function to get value (handles both string and array cases)
  const getValue = (value) => {
    if (Array.isArray(value)) {
      return value[0]; // Take first element if it's an array
    }
    return value;
  };
  
  // Helper function to convert checkbox values to boolean
  const getBooleanValue = (value) => {
    const val = getValue(value);
    if (val === 'on' || val === 'true' || val === true) {
      return true;
    }
    if (val === 'false' || val === false) {
      return false;
    }
    return undefined; // Don't set the field if it's not a valid boolean
  };
  
  const parsed = {};
  let tourTypesProvided = false;
  const parseMultiValue = (value) => {
    if (value === undefined || value === null) return [];
    if (Array.isArray(value)) {
      return value.map((v) => String(v).trim()).filter(Boolean);
    }
    if (typeof value === 'string') {
      try {
        const maybeJson = JSON.parse(value);
        if (Array.isArray(maybeJson)) {
          return maybeJson.map((v) => String(v).trim()).filter(Boolean);
        }
      } catch (err) {
        // not JSON, fallback to comma separated
      }
      return value.split(',').map((v) => v.trim()).filter(Boolean);
    }
    return [];
  };
  
  // Copy all fields, handling arrays and special cases
  Object.keys(body).forEach(key => {
    if (key === 'isVerified') {
      const boolVal = getBooleanValue(body[key]);
      if (boolVal !== undefined) {
        parsed[key] = boolVal;
      }
    } else if (key === 'isFeatured') {
      const boolVal = getBooleanValue(body[key]);
      if (boolVal !== undefined) {
        parsed[key] = boolVal;
      }
    } else if (key === 'replaceGallery') {
      // This is used for logic, not saved to DB, so convert to boolean for internal use
      parsed[key] = getBooleanValue(body[key]) || false;
    } else if (key === 'tourTypes' || key === 'tourTypes[]') {
      parsed.tourTypes = parseMultiValue(body[key]);
      tourTypesProvided = true;
    } else {
      parsed[key] = getValue(body[key]);
    }
  });
  
  // Handle address parsing if it's a JSON string
  if (parsed.contactInfo && parsed.contactInfo.address) {
    try {
      if (typeof parsed.contactInfo.address === 'string') {
        parsed.contactInfo.address = JSON.parse(parsed.contactInfo.address);
      }
    } catch (e) {
      console.error('Error parsing address:', e);
      parsed.contactInfo.address = {};
    }
  }
  
  if (tourTypesProvided) {
    parsed.tourTypes = parsed.tourTypes || [];
  } else {
    delete parsed.tourTypes;
  }
  if (parsed.primaryTourType && typeof parsed.primaryTourType === 'string') {
    parsed.primaryTourType = parsed.primaryTourType.trim();
    if (parsed.primaryTourType && parsed.tourTypes && !parsed.tourTypes.includes(parsed.primaryTourType)) {
      parsed.tourTypes.push(parsed.primaryTourType);
    }
  }

  console.log('Parsed form data:', JSON.stringify(parsed, null, 2));
  return parsed;
};

// @desc    Get all agencies
// @route   GET /api/agencies
// @access  Public (for now)
const getAllAgencies = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search,
      city,
      verified,
      status,
      featured,
      tourType
    } = req.query;

    // Build query object
    const query = {};
    
    console.log('Filter params:', { page, limit, search, city, verified, status });
    
    // Only add status filter if it's provided
    if (status && status !== '') {
      query.status = status;
    }
    
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }
    
    if (city) {
      query.cityLocation = { $regex: city, $options: 'i' };
    }
    
    if (verified !== undefined && verified !== '') {
      query.isVerified = verified === 'true';
    }
    if (featured !== undefined && featured !== '') {
      query.isFeatured = featured === 'true';
    }
    if (tourType) {
      query.$and = [
        ...(query.$and || []),
        {
          $or: [
            { primaryTourType: tourType },
            { tourTypes: tourType }
          ]
        }
      ];
    }

    console.log('Final query:', JSON.stringify(query, null, 2));

    const agencies = await Agency.find(query)
      .select('-adminNotes') // Hide admin notes from public API
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ isFeatured: -1, featureOrder: 1, createdAt: -1 });

    const total = await Agency.countDocuments(query);

    res.json({
      success: true,
      data: agencies,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get agencies error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching agencies'
    });
  }
};

// @desc    Get single agency
// @route   GET /api/agencies/:id
// @access  Public
const getAgencyById = async (req, res) => {
  try {
    const agency = await Agency.findById(req.params.id)
      .select('-adminNotes');

    if (!agency) {
      return res.status(404).json({
        success: false,
        message: 'Agency not found'
      });
    }

    res.json({
      success: true,
      data: agency
    });
  } catch (error) {
    console.error('Get agency error:', error);
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        message: 'Agency not found'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Server error while fetching agency'
    });
  }
};

// @desc    Create new agency
// @route   POST /api/agencies
// @access  Admin only (for now public for testing)
const createAgency = async (req, res) => {
  try {
    // Check validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    // FIXED: Parse form data properly
    const agencyData = parseFormData(req.body);
    
    console.log('Parsed agency data:', JSON.stringify(agencyData, null, 2));

    // Handle logo upload if provided
    if (req.files && req.files.logo) {
      const logoResult = await uploadToCloudinary(req.files.logo[0], 'agencies/logos');
      agencyData.logo = {
        url: logoResult.secure_url,
        publicId: logoResult.public_id
      };
    }

    // Handle gallery uploads if provided
    if (req.files && req.files.gallery) {
      const galleryUploads = await Promise.all(
        req.files.gallery.map(async (file, index) => {
          const result = await uploadToCloudinary(file, 'agencies/gallery');
          return {
            url: result.secure_url,
            publicId: result.public_id,
            caption: req.body.galleryCaptions ? req.body.galleryCaptions[index] : ''
          };
        })
      );
      agencyData.gallery = galleryUploads;
    }

    if (!agencyData.tourTypes || agencyData.tourTypes.length === 0) {
      agencyData.tourTypes = agencyData.primaryTourType ? [agencyData.primaryTourType] : [];
    }

    const agency = new Agency(agencyData);
    const savedAgency = await agency.save();

    res.status(201).json({
      success: true,
      message: 'Agency created successfully',
      data: savedAgency
    });
  } catch (error) {
    console.error('Create agency error:', error);
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => ({
        field: err.path,
        message: err.message
      }));
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors
      });
    }
    res.status(500).json({
      success: false,
      message: 'Server error while creating agency'
    });
  }
};

// @desc    Update agency
// @route   PUT /api/agencies/:id
// @access  Admin only
const updateAgency = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const agency = await Agency.findById(req.params.id);
    if (!agency) {
      return res.status(404).json({
        success: false,
        message: 'Agency not found'
      });
    }

    // FIXED: Parse form data properly
    const updateData = parseFormData(req.body);
    
    console.log('Parsed update data:', JSON.stringify(updateData, null, 2));

    // Handle logo deletion (if requested without new upload)
    if (req.body.deleteLogo === 'true' && req.body.logoPublicId) {
      try {
        await deleteFromCloudinary(req.body.logoPublicId);
        updateData.logo = null;
      } catch (error) {
        console.error('Error deleting logo from Cloudinary:', error);
      }
    }

    // Handle logo update
    if (req.files && req.files.logo) {
      // Delete old logo if exists
      if (agency.logo && agency.logo.publicId) {
        try {
          await deleteFromCloudinary(agency.logo.publicId);
        } catch (error) {
          console.error('Error deleting old logo from Cloudinary:', error);
        }
      }
      
      const logoResult = await uploadToCloudinary(req.files.logo[0], 'agencies/logos');
      updateData.logo = {
        url: logoResult.secure_url,
        publicId: logoResult.public_id
      };
    }

    // Handle gallery deletions (specific images to delete)
    if (req.body.deleteGalleryIds) {
      try {
        const deleteIds = typeof req.body.deleteGalleryIds === 'string' 
          ? JSON.parse(req.body.deleteGalleryIds) 
          : req.body.deleteGalleryIds;
        
        if (Array.isArray(deleteIds) && deleteIds.length > 0) {
          // Delete from Cloudinary
          await Promise.all(
            deleteIds.map(publicId => 
              deleteFromCloudinary(publicId).catch(err => {
                console.error(`Error deleting gallery image ${publicId}:`, err);
                return null;
              })
            )
          );
          
          // Remove from gallery array
          updateData.gallery = agency.gallery.filter(
            img => !img.publicId || !deleteIds.includes(img.publicId)
          );
        }
      } catch (error) {
        console.error('Error processing gallery deletions:', error);
      }
    }

    // Handle gallery update
    if (req.files && req.files.gallery) {
      // Check if we should replace gallery (now properly parsed as boolean)
      const shouldReplaceGallery = updateData.replaceGallery === true;
      
      // Delete old gallery images if replacing
      if (shouldReplaceGallery && agency.gallery.length > 0) {
        await Promise.all(
          agency.gallery.map(img => 
            img.publicId ? deleteFromCloudinary(img.publicId).catch(err => {
              console.error('Error deleting gallery image:', err);
              return null;
            }) : Promise.resolve()
          )
        );
      }
      
      const galleryUploads = await Promise.all(
        req.files.gallery.map(async (file, index) => {
          const result = await uploadToCloudinary(file, 'agencies/gallery');
          return {
            url: result.secure_url,
            publicId: result.public_id,
            caption: req.body.galleryCaptions ? req.body.galleryCaptions[index] : ''
          };
        })
      );
      
      // Merge with existing gallery (excluding deleted ones)
      const currentGallery = updateData.gallery || agency.gallery;
      updateData.gallery = shouldReplaceGallery 
        ? galleryUploads 
        : [...currentGallery, ...galleryUploads];
    }
    
    // Remove replaceGallery from updateData as it's not a model field
    delete updateData.replaceGallery;

    const updatedAgency = await Agency.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );

    res.json({
      success: true,
      message: 'Agency updated successfully',
      data: updatedAgency
    });
  } catch (error) {
    console.error('Update agency error:', error);
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => ({
        field: err.path,
        message: err.message
      }));
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors
      });
    }
    res.status(500).json({
      success: false,
      message: 'Server error while updating agency'
    });
  }
};

// @desc    Delete agency
// @route   DELETE /api/agencies/:id
// @access  Admin only
const deleteAgency = async (req, res) => {
  try {
    const agency = await Agency.findById(req.params.id);
    
    if (!agency) {
      return res.status(404).json({
        success: false,
        message: 'Agency not found'
      });
    }

    // Delete associated images from Cloudinary
    const deletePromises = [];
    
    if (agency.logo && agency.logo.publicId) {
      deletePromises.push(deleteFromCloudinary(agency.logo.publicId));
    }
    
    if (agency.gallery.length > 0) {
      agency.gallery.forEach(img => {
        if (img.publicId) {
          deletePromises.push(deleteFromCloudinary(img.publicId));
        }
      });
    }

    await Promise.all(deletePromises);

    await Agency.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'Agency deleted successfully'
    });
  } catch (error) {
    console.error('Delete agency error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while deleting agency'
    });
  }
};

module.exports = {
  getAllAgencies,
  getAgencyById,
  createAgency,
  updateAgency,
  deleteAgency
};