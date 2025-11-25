
// routes/destinationCategoryRoutes.js - ENHANCED
const express = require('express');
const multer = require('multer');
const {
  getAllDestinationCategories,
  getDestinationCategoryById,
  createDestinationCategory,
  updateDestinationCategory,
  deleteDestinationCategory,
  getCategoriesByRegion,
  getCategoriesByType,
  updateCategoryStatus
} = require('../controllers/destinationCategoryController');

const router = express.Router();
const { protect, authorize } = require('../middleware/auth');

// Multer configuration for file uploads
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  // Check if file is an image
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed'), false);
  }
};

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
    files: 1 // Only one file allowed
  },
  fileFilter: fileFilter
});

// Validation middleware for required fields - ENHANCED
const validateCategoryData = (req, res, next) => {
  const { parentRegion, categoryName, categoryType, description } = req.body;
  
  const errors = [];
  
  if (!parentRegion) errors.push('parentRegion is required');
  if (!categoryName) errors.push('categoryName is required');
  if (!categoryType) errors.push('categoryType is required');
  if (!description) errors.push('description is required');
  
  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors
    });
  }

  next();
};

// Error handling middleware for multer
const handleMulterError = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'File size too large. Maximum 5MB allowed.'
      });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        success: false,
        message: 'Too many files uploaded.'
      });
    }
  }
  
  if (err.message === 'Only image files are allowed') {
    return res.status(400).json({
      success: false,
      message: 'Only image files are allowed'
    });
  }
  
  next(err);
};

// Routes

// GET /api/destination-categories - Get all destination categories with filtering and pagination
router.get('/', getAllDestinationCategories);

// GET /api/destination-categories/region/:regionId - Get categories by parent region
router.get('/region/:regionId', getCategoriesByRegion);

// GET /api/destination-categories/type/:categoryType - Get categories by type
router.get('/type/:categoryType', getCategoriesByType);

// GET /api/destination-categories/:id - Get single destination category by ID
router.get('/:id', getDestinationCategoryById);

// POST /api/destination-categories - Create new destination category
router.post('/', 
  protect,
  authorize('admin'),
  upload.single('bannerImage'), 
  handleMulterError,
  validateCategoryData, 
  createDestinationCategory
);

// PUT /api/destination-categories/:id - Update destination category
router.put('/:id', 
  protect,
  authorize('admin'),
  upload.single('bannerImage'), 
  handleMulterError,
  updateDestinationCategory
);

// PATCH /api/destination-categories/:id/status - Update category status only
router.patch('/:id/status', protect, authorize('admin'), updateCategoryStatus);

// DELETE /api/destination-categories/:id - Delete destination category
router.delete('/:id', protect, authorize('admin'), deleteDestinationCategory);

module.exports = router;