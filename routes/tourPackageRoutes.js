// routes/tourPackageRoutes.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const { protect, authorize } = require('../middleware/auth');
const {
    createTourPackage,
    getAllTourPackages,
    getTourPackageById,
    updateTourPackage,
    deleteTourPackage
} = require('../controllers/tourPackageController');

// --- Multer Configuration for Tour Package Images ---
// Using memoryStorage to process files before uploading to Cloudinary
const storage = multer.memoryStorage();

// Filter to allow only image files
const fileFilter = (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
        cb(null, true);
    } else {
        cb(new Error('Invalid file type. Only images are allowed.'), false);
    }
};

// Multer upload instance
const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB file size limit
    }
});

// --- Tour Package API Routes ---

// Route for creating a new package and getting all packages
router.route('/')
    .post(
        protect,
        authorize('admin'),
        // Middleware to handle multiple file fields
        upload.fields([
            { name: 'mainImage', maxCount: 1 },
            { name: 'galleryImages', maxCount: 10 } // Allow up to 10 gallery images
        ]),
        createTourPackage
    )
    .get(getAllTourPackages);

// Route for getting, updating, and deleting a single package by ID
router.route('/:id')
    .get(getTourPackageById)
    .put(
        protect,
        authorize('admin'),
        upload.fields([
            { name: 'mainImage', maxCount: 1 },
            { name: 'galleryImages', maxCount: 10 }
        ]),
        updateTourPackage
    )
    .delete(protect, authorize('admin'), deleteTourPackage);

module.exports = router;
