// routes/agencyRoutes.js
const express = require('express');
const router = express.Router();
const multer = require('multer');

const {
  getAllAgencies,
  getAgencyById,
  createAgency,
  updateAgency,
  deleteAgency
} = require('../controllers/agencyController');
const { protect, authorize } = require('../middleware/auth');

// Multer configuration
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

// Helper function to get first value from array or return value as-is
const getValue = (value) => {
  return Array.isArray(value) ? value[0] : value;
};

// Validation middleware for creating agencies
const createValidation = (req, res, next) => {
  const errors = [];
  
  // Required fields
  const name = getValue(req.body.name);
  if (!name || name.trim().length < 2) {
    errors.push({
      field: 'name',
      message: 'Agency name is required and must be at least 2 characters'
    });
  }
  
  const cityLocation = getValue(req.body.cityLocation);
  if (!cityLocation || cityLocation.trim().length < 2) {
    errors.push({
      field: 'cityLocation',
      message: 'City location is required'
    });
  }
  
  // Phone validation
  const phone = getValue(req.body['contactInfo[phone]'] || req.body.contactInfo?.phone);
  if (!phone || !/^[6-9]\d{9}$/.test(phone.toString().trim())) {
    errors.push({
      field: 'contactInfo.phone',
      message: 'Valid phone number is required (10 digits starting with 6-9)'
    });
  }
  
  // Email validation
  const email = getValue(req.body['contactInfo[email]'] || req.body.contactInfo?.email);
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!email || !emailRegex.test(email.toString().trim())) {
    errors.push({
      field: 'contactInfo.email',
      message: 'Valid email address is required'
    });
  }
  
  // Optional validations
  const instagramLink = getValue(req.body.instagramLink);
  if (instagramLink && instagramLink.trim()) {
    const instaRegex = /^https:\/\/(www\.)?instagram\.com\/[a-zA-Z0-9._]+\/?$/;
    if (!instaRegex.test(instagramLink.trim())) {
      errors.push({
        field: 'instagramLink',
        message: 'Please enter a valid Instagram URL'
      });
    }
  }
  
  const description = getValue(req.body.description);
  if (description && description.length > 1000) {
    errors.push({
      field: 'description',
      message: 'Description cannot exceed 1000 characters'
    });
  }
  
  const adminNotes = getValue(req.body.adminNotes);
  if (adminNotes && adminNotes.length > 500) {
    errors.push({
      field: 'adminNotes',
      message: 'Admin notes cannot exceed 500 characters'
    });
  }
  
  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors
    });
  }
  
  next();
};

// Validation middleware for updating agencies (lenient - only validates provided fields)
const updateValidation = (req, res, next) => {
  const errors = [];
  
  // Only validate if field is provided
  const name = getValue(req.body.name);
  if (name && name.trim().length < 2) {
    errors.push({
      field: 'name',
      message: 'Agency name must be at least 2 characters'
    });
  }
  
  const cityLocation = getValue(req.body.cityLocation);
  if (cityLocation && cityLocation.trim().length < 2) {
    errors.push({
      field: 'cityLocation',
      message: 'City location must be at least 2 characters'
    });
  }
  
  // Phone validation (if provided)
  const phone = getValue(req.body['contactInfo[phone]'] || req.body.contactInfo?.phone);
  if (phone && !/^[6-9]\d{9}$/.test(phone.toString().trim())) {
    errors.push({
      field: 'contactInfo.phone',
      message: 'Please enter a valid Indian phone number (10 digits starting with 6-9)'
    });
  }
  
  // Email validation (if provided)
  const email = getValue(req.body['contactInfo[email]'] || req.body.contactInfo?.email);
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (email && !emailRegex.test(email.toString().trim())) {
    errors.push({
      field: 'contactInfo.email',
      message: 'Please enter a valid email address'
    });
  }
  
  // Optional validations
  const instagramLink = getValue(req.body.instagramLink);
  if (instagramLink && instagramLink.trim()) {
    const instaRegex = /^https:\/\/(www\.)?instagram\.com\/[a-zA-Z0-9._]+\/?$/;
    if (!instaRegex.test(instagramLink.trim())) {
      errors.push({
        field: 'instagramLink',
        message: 'Please enter a valid Instagram URL'
      });
    }
  }
  
  const description = getValue(req.body.description);
  if (description && description.length > 1000) {
    errors.push({
      field: 'description',
      message: 'Description cannot exceed 1000 characters'
    });
  }
  
  const adminNotes = getValue(req.body.adminNotes);
  if (adminNotes && adminNotes.length > 500) {
    errors.push({
      field: 'adminNotes',
      message: 'Admin notes cannot exceed 500 characters'
    });
  }
  
  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors
    });
  }
  
  next();
};

// Routes
router.get('/', getAllAgencies);
router.get('/:id', getAgencyById);

router.post('/', 
  protect,
  authorize('admin'),
  upload.fields([
    { name: 'logo', maxCount: 1 },
    { name: 'gallery', maxCount: 10 }
  ]),
  createValidation,
  createAgency
);

router.put('/:id',
  protect,
  authorize('admin'),
  upload.fields([
    { name: 'logo', maxCount: 1 },
    { name: 'gallery', maxCount: 10 }
  ]),
  updateValidation,
  updateAgency
);

router.delete('/:id', protect, authorize('admin'), deleteAgency);

module.exports = router;