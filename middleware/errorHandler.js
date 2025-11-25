// middleware/errorHandler.js - FIXED
const multer = require('multer');

const errorHandler = (err, req, res, next) => {
  console.error('Error occurred:', err);

  // Multer file upload errors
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

  // File type validation error
  if (err.message === 'Only image files are allowed') {
    return res.status(400).json({
      success: false,
      message: 'Only image files are allowed'
    });
  }

  // MongoDB validation errors - FIXED
  if (err.name === 'ValidationError') {
    let errors = [];
    
    // Check if err.errors exists and is an object
    if (err.errors && typeof err.errors === 'object') {
      errors = Object.values(err.errors).map(error => ({
        field: error.path,
        message: error.message
      }));
    }
    
    return res.status(400).json({
      success: false,
      message: err.message || 'Validation failed',
      errors
    });
  }

  // MongoDB cast errors (invalid ObjectId)
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid ID format'
    });
  }

  // MongoDB duplicate key error
  if (err.code === 11000) {
    return res.status(400).json({
      success: false,
      message: 'Duplicate entry found'
    });
  }

  // Default server error
  res.status(500).json({
    success: false,
    message: 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
};

module.exports = { errorHandler };