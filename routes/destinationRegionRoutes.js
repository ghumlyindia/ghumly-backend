// routes/destinationRegionRoutes.js
const express = require('express');
const multer = require('multer');
const {
  getAllDestinationRegions,
  getDestinationRegionById,
  createDestinationRegion,
  updateDestinationRegion,
  deleteDestinationRegion,
  getRegionsByTag,
  updateRegionStatus
} = require('../controllers/destinationRegionController');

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

// Validation middleware for required fields
const validateRegionData = (req, res, next) => {
  const { name, regionTag, description } = req.body;
  
  if (!name || !regionTag || !description) {
    return res.status(400).json({
      success: false,
      message: 'Name, regionTag, and description are required fields'
    });
  }

  // Validate regionTag enum
  const validTags = ['North', 'South', 'East', 'West', 'Central', 'Northeast'];
  if (!validTags.includes(regionTag)) {
    return res.status(400).json({
      success: false,
      message: `Invalid regionTag. Must be one of: ${validTags.join(', ')}`
    });
  }

  next();
};

// Routes



// GET /api/destination-regions/tag/:regionTag - Get regions by tag
router.get('/tag/:regionTag', getRegionsByTag);

// GET /api/destination-regions - Get all destination regions with filtering and pagination
router.get('/', getAllDestinationRegions);

// GET /api/destination-regions/:id - Get single destination region by ID
router.get('/:id', getDestinationRegionById);

// POST /api/destination-regions - Create new destination region
router.post('/', 
  protect,
  authorize('admin'),
  upload.single('bannerImage'), 
  validateRegionData, 
  createDestinationRegion
);

// PUT /api/destination-regions/:id - Update destination region
router.put('/:id', 
  protect,
  authorize('admin'),
  upload.single('bannerImage'), 
  updateDestinationRegion
);

// PATCH /api/destination-regions/:id/status - Update region status only
router.patch('/:id/status', protect, authorize('admin'), updateRegionStatus);

// DELETE /api/destination-regions/:id - Delete destination region
router.delete('/:id', protect, authorize('admin'), deleteDestinationRegion);

module.exports = router;