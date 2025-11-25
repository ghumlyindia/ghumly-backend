  // server.js
  const express = require('express');
  const mongoose = require('mongoose');
  const cors = require('cors');
  const helmet = require('helmet');
  const rateLimit = require('express-rate-limit');
  require('dotenv').config();

  const agencyRoutes = require('./routes/agencyRoutes');
  const destinationRegionRoutes = require('./routes/destinationRegionRoutes');
  const destinationCategoryRoutes = require('./routes/destinationCategoryRoutes');
  const tourPackageRoutes = require('./routes/tourPackageRoutes'); 
  const authRoutes = require('./routes/authRoutes');
  const bookingRoutes = require('./routes/bookingRoutes');
  const reviewRoutes = require('./routes/reviewRoutes');
const userRoutes = require('./routes/userRoutes');

  const { errorHandler } = require('./middleware/errorHandler');

  const app = express();

  // Security middleware
  app.use(helmet());

  // Rate limiting
  // In development, disable or relax rate limiting to avoid 429s while testing the admin panel
  const isProduction = process.env.NODE_ENV === 'production';
  if (isProduction) {
    // Strict limiter for production
    const limiter = rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 100,
      message: 'Too many requests from this IP, please try again later.'
    });
    app.use(limiter);
  } else {
    // Relaxed limiter (or comment out to disable entirely during local dev)
    const devLimiter = rateLimit({
      windowMs: 60 * 1000, // 1 minute
      max: 1000
    });
    app.use(devLimiter);
  }

  // CORS configuration
  app.use(cors());

  // Body parsing middleware
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Database connection
  mongoose.connect(process.env.MONGODB_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(() => console.log('✅ MongoDB connected successfully'))
  .catch((err) => console.error('❌ MongoDB connection error:', err));

  // API Routes
  app.use('/api/agencies', agencyRoutes);
  app.use('/api/destination-regions', destinationRegionRoutes);
  app.use('/api/destination-categories', destinationCategoryRoutes);
  app.use('/api/tour-packages', tourPackageRoutes); 
  app.use('/api/auth', authRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/reviews', reviewRoutes);
  app.use('/api/users', userRoutes);
  
  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({ 
      status: 'OK', 
      message: 'Ghumly Backend is running!',
      timestamp: new Date().toISOString()
    });
  });

  // Error handling middleware (must be after routes)
  app.use(errorHandler);

  // 404 handler for undefined routes
  app.use('*', (req, res) => {
    res.status(404).json({ 
      success: false, 
      message: 'Route not found' 
    });
  });

  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
  });