const User = require('../models/User');

// GET /api/users
// Admin only - list users with pagination and search
exports.getUsers = async (req, res) => {
  try {
    const { page = 1, limit = 20, search } = req.query;
    const query = {};
    if (search) {
      const regex = new RegExp(search, 'i');
      query.$or = [
        { name: regex },
        { email: regex },
        { phone: regex }
      ];
    }

    const users = await User.find(query)
      .select('-password -resetPasswordToken -resetPasswordExpires -otp -otpExpires')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await User.countDocuments(query);

    res.json({
      success: true,
      data: users,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ success: false, message: 'Error fetching users' });
  }
};

// GET /api/users/:id
// Admin only - user detail with booking history
exports.getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select('-password -resetPasswordToken -resetPasswordExpires -otp -otpExpires')
      .populate({
        path: 'bookingHistory',
        populate: {
          path: 'tourPackage',
          select: 'title mainImage price startDate durationDays durationNights',
          populate: [
            { path: 'agency', select: 'name' },
            { path: 'region', select: 'name' },
            { path: 'category', select: 'categoryName' }
          ]
        }
      });

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.json({ success: true, data: user });
  } catch (error) {
    console.error('Get user by id error:', error);
    res.status(500).json({ success: false, message: 'Error fetching user' });
  }
};

// DELETE /api/users/:id
// Admin only - delete a user
exports.deleteUser = async (req, res) => {
  try {
    const userId = req.params.id;

    // Prevent deleting yourself
    if (userId === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'You cannot delete your own account'
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if user has bookings
    const Booking = require('../models/Booking');
    const bookingCount = await Booking.countDocuments({ user: userId });

    if (bookingCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete user with ${bookingCount} booking(s). Please cancel or delete bookings first.`
      });
    }

    await User.findByIdAndDelete(userId);

    res.json({
      success: true,
      message: 'User deleted successfully'
    });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting user',
      error: error.message
    });
  }
};


