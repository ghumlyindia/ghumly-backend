// controllers/authController.js
const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { sendEmail } = require('../utils/email.js');
const crypto = require('crypto');

// Generate JWT token
const generateToken = (userId) => {
    return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRE || '30d'
    });
};

// Send OTP for registration
exports.sendOtp = async (req, res) => {
    const { email, name } = req.body;

    try {
        // Validation
        if (!email || !name) {
            return res.status(400).json({ 
                success: false, 
                message: 'Please provide email and name.' 
            });
        }

        // Basic email format validation
        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        if (!emailRegex.test(String(email).trim())) {
            return res.status(400).json({
                success: false,
                message: 'Please enter a valid email address.'
            });
        }

        // Check if user already exists and is verified
        const existingUser = await User.findOne({ email });
        if (existingUser && existingUser.isVerified) {
            return res.status(400).json({ 
                success: false, 
                message: 'User already exists with this email. Please login instead.' 
            });
        }

        const otp = crypto.randomInt(100000, 999999).toString();

        let user;
        if (existingUser) {
            // Update existing unverified user
            user = existingUser;
            user.name = name;
        } else {
            // Create new user
            user = new User({ 
                email, 
                name, 
                password: 'tempPassword' // Will be set during verification
            });
        }

        user.otp = otp;
        user.otpExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
        await user.save();

        // Send OTP email
        const emailTemplate = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                <div style="text-align: center; margin-bottom: 30px;">
                    <h1 style="color: #2563eb; margin-bottom: 10px;">🌍 Welcome to Ghumly!</h1>
                    <p style="color: #666; font-size: 16px;">Your journey to amazing destinations starts here</p>
                </div>
                
                <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 12px; margin-bottom: 30px; text-align: center;">
                    <h2 style="color: white; margin-bottom: 15px;">Email Verification</h2>
                    <p style="color: white; margin-bottom: 20px;">Hello ${name},</p>
                    <p style="color: white; margin-bottom: 25px;">Use this OTP to verify your account and start booking amazing tours:</p>
                    
                    <div style="background: rgba(255,255,255,0.2); padding: 20px; border-radius: 8px; margin: 20px 0;">
                        <h1 style="color: white; font-size: 36px; margin: 0; letter-spacing: 8px;">${otp}</h1>
                    </div>
                    
                    <p style="color: rgba(255,255,255,0.9); font-size: 14px; margin: 0;">This code will expire in 10 minutes</p>
                </div>
                
                <div style="text-align: center; color: #666;">
                    <p>Ready to explore incredible tour packages from trusted agencies!</p>
                    <p style="font-size: 12px;">If you didn't create an account, please ignore this email.</p>
                </div>
            </div>
        `;

        const mailResult = await sendEmail(
            email,
            'Welcome to Ghumly - Verify Your Account 🌍',
            emailTemplate
        );

        if (!mailResult?.success) {
            // If mail provider rejects (e.g., invalid recipient), return 400 to user
            return res.status(400).json({
                success: false,
                message: 'Unable to send OTP to this email. Please check the email address and try again.'
            });
        }

        res.status(200).json({ 
            success: true, 
            message: 'OTP sent to your email successfully. Check your inbox!' 
        });
    } catch (error) {
        console.error('Send OTP error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error sending OTP. Please try again.' 
        });
    }
};

// Verify OTP and complete registration
exports.verifyOtpAndRegister = async (req, res) => {
    const { email, otp, password, phone } = req.body;

    try {
        // Validation
        if (!email || !otp || !password || !phone) {
            return res.status(400).json({ 
                success: false, 
                message: 'Please provide email, OTP, password, and phone number.' 
            });
        }
        // Phone validation (Indian 10-digit starting 6-9)
        const phoneStr = String(phone).trim();
        if (!/^[6-9]\d{9}$/.test(phoneStr)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Please provide a valid 10-digit Indian phone number.' 
            });
        }

        if (password.length < 6) {
            return res.status(400).json({ 
                success: false, 
                message: 'Password must be at least 6 characters long.' 
            });
        }

        // Find user with valid OTP
        const user = await User.findOne({
            email,
            otp,
            otpExpires: { $gt: Date.now() }
        });

        if (!user) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid or expired OTP. Please try again.' 
            });
        }

        // Update user
        user.password = password;
        user.phone = phoneStr;
        user.otp = undefined;
        user.otpExpires = undefined;
        user.isVerified = true;
        await user.save();

        // Generate token
        const token = generateToken(user._id);

        res.status(201).json({ 
            success: true, 
            message: 'Welcome to Ghumly! Your account has been created successfully.',
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                role: user.role,
                isVerified: user.isVerified,
                bookingHistory: user.bookingHistory
            }
        });
    } catch (error) {
        console.error('Verify OTP error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error creating account. Please try again.' 
        });
    }
};

// Login user
exports.login = async (req, res) => {
    const { email, password } = req.body;

    try {
        // Validation
        if (!email || !password) {
            return res.status(400).json({ 
                success: false, 
                message: 'Please provide email and password.' 
            });
        }

        // Find user and include password
        const user = await User.findOne({ email })
            .select('+password')
            .populate('bookingHistory');
            
        if (!user) {
            return res.status(401).json({ 
                success: false, 
                message: 'Invalid email or password.' 
            });
        }

        // Check if user is verified
        if (!user.isVerified) {
            return res.status(401).json({ 
                success: false, 
                message: 'Please verify your email first. Check your inbox for OTP.' 
            });
        }

        // Check password
        const isPasswordValid = await user.comparePassword(password);
        if (!isPasswordValid) {
            return res.status(401).json({ 
                success: false, 
                message: 'Invalid email or password.' 
            });
        }

        // Generate token
        const token = generateToken(user._id);

        res.status(200).json({ 
            success: true, 
            message: 'Welcome back to Ghumly! Login successful.',
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                role: user.role,
                isVerified: user.isVerified,
                bookingHistory: user.bookingHistory
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error during login. Please try again.' 
        });
    }
};

// Forgot password - send reset token
exports.forgotPassword = async (req, res) => {
    const { email } = req.body;

    try {
        if (!email) {
            return res.status(400).json({ 
                success: false, 
                message: 'Please provide email address.' 
            });
        }

        const user = await User.findOne({ email });
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'No account found with this email address.' 
            });
        }

        if (!user.isVerified) {
            return res.status(400).json({ 
                success: false, 
                message: 'Please verify your email first.' 
            });
        }

        // Generate reset token
        const resetToken = user.createPasswordResetToken();
        await user.save({ validateBeforeSave: false });

        // Create reset URL (update with your frontend URL)
        const resetURL = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password?token=${resetToken}`;

        const emailTemplate = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                <div style="text-align: center; margin-bottom: 30px;">
                    <h1 style="color: #2563eb; margin-bottom: 10px;">🌍 Ghumly</h1>
                    <h2 style="color: #333; margin-bottom: 10px;">Password Reset Request</h2>
                    <p style="color: #666; font-size: 16px;">We received a request to reset your password</p>
                </div>
                
                <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 30px;">
                    <p style="color: #333; margin-bottom: 20px;">Hello ${user.name},</p>
                    <p style="color: #666; line-height: 1.6; margin-bottom: 20px;">
                        Someone requested a password reset for your Ghumly account. If this was you, click the button below to reset your password. This link will expire in 10 minutes.
                    </p>
                    
                    <div style="text-align: center; margin: 30px 0;">
                        <a href="${resetURL}" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 15px 30px; text-decoration: none; border-radius: 8px; display: inline-block; font-weight: 500; font-size: 16px;">
                            Reset My Password
                        </a>
                    </div>
                    
                    <p style="color: #666; font-size: 14px; line-height: 1.5; margin-top: 20px;">
                        If the button doesn't work, copy and paste this link in your browser:<br>
                        <a href="${resetURL}" style="color: #2563eb; word-break: break-all;">${resetURL}</a>
                    </p>
                </div>
                
                <div style="text-align: center; color: #999; font-size: 12px;">
                    <p>If you didn't request this password reset, please ignore this email.</p>
                    <p>This link will expire in 10 minutes for security reasons.</p>
                    <p>Happy travels with Ghumly! 🏔️✈️</p>
                </div>
            </div>
        `;

        await sendEmail(
            user.email,
            'Reset Your Ghumly Password 🔐',
            emailTemplate
        );

        res.status(200).json({ 
            success: true, 
            message: 'Password reset email sent successfully. Please check your inbox!' 
        });
    } catch (error) {
        console.error('Forgot password error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error sending password reset email. Please try again.' 
        });
    }
};

// Reset password
exports.resetPassword = async (req, res) => {
    const { token } = req.params;
    const { password } = req.body;

    try {
        if (!password) {
            return res.status(400).json({ 
                success: false, 
                message: 'Please provide new password.' 
            });
        }

        if (password.length < 6) {
            return res.status(400).json({ 
                success: false, 
                message: 'Password must be at least 6 characters long.' 
            });
        }

        // Hash token and find user
        const hashedToken = crypto
            .createHash('sha256')
            .update(token)
            .digest('hex');

        const user = await User.findOne({
            resetPasswordToken: hashedToken,
            resetPasswordExpires: { $gt: Date.now() }
        });

        if (!user) {
            return res.status(400).json({ 
                success: false, 
                message: 'Password reset token is invalid or has expired.' 
            });
        }

        // Set new password
        user.password = password;
        user.resetPasswordToken = undefined;
        user.resetPasswordExpires = undefined;
        await user.save();

        // Generate new token
        const authToken = generateToken(user._id);

        res.status(200).json({ 
            success: true, 
            message: 'Password reset successful! You are now logged in.',
            token: authToken,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                role: user.role,
                isVerified: user.isVerified
            }
        });
    } catch (error) {
        console.error('Reset password error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error resetting password. Please try again.' 
        });
    }
};

// Get current user profile with booking history
exports.getProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user.id)
            .select('-password')
            .populate({
                path: 'bookingHistory',
                populate: {
                    path: 'tourPackage',
                    select: 'title mainImage price agency',
                    populate: {
                        path: 'agency',
                        select: 'name'
                    }
                }
            });
        
        res.status(200).json({ 
            success: true, 
            user 
        });
    } catch (error) {
        console.error('Get profile error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error fetching profile.' 
        });
    }
};

// Update user profile (keeping it simple)
exports.updateProfile = async (req, res) => {
    const { name, phone } = req.body;

    try {
        if (!name) {
            return res.status(400).json({ 
                success: false, 
                message: 'Name is required.' 
            });
        }

        const updateData = { name };
        if (phone) updateData.phone = phone;

        const user = await User.findByIdAndUpdate(
            req.user.id,
            updateData,
            { new: true, runValidators: true }
        ).select('-password');

        res.status(200).json({ 
            success: true, 
            message: 'Profile updated successfully!',
            user 
        });
    } catch (error) {
        console.error('Update profile error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error updating profile.' 
        });
    }
};

// Change password
exports.changePassword = async (req, res) => {
    const { currentPassword, newPassword } = req.body;

    try {
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ 
                success: false, 
                message: 'Please provide current and new password.' 
            });
        }

        if (newPassword.length < 6) {
            return res.status(400).json({ 
                success: false, 
                message: 'New password must be at least 6 characters long.' 
            });
        }

        // Get user with password
        const user = await User.findById(req.user.id).select('+password');

        // Check current password
        const isPasswordValid = await user.comparePassword(currentPassword);
        if (!isPasswordValid) {
            return res.status(400).json({ 
                success: false, 
                message: 'Current password is incorrect.' 
            });
        }

        // Update password
        user.password = newPassword;
        await user.save();

        res.status(200).json({ 
            success: true, 
            message: 'Password changed successfully!' 
        });
    } catch (error) {
        console.error('Change password error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error changing password.' 
        });
    }
};

// Get user's booking history
exports.getBookingHistory = async (req, res) => {
    try {
        const user = await User.findById(req.user.id)
            .populate({
                path: 'bookingHistory',
                populate: {
                    path: 'tourPackage',
                    select: 'title mainImage price duration region category',
                    populate: [
                        { path: 'agency', select: 'name logo' },
                        { path: 'region', select: 'name' },
                        { path: 'category', select: 'name' }
                    ]
                }
            });

        res.status(200).json({
            success: true,
            bookings: user.bookingHistory,
            totalBookings: user.bookingHistory.length
        });
    } catch (error) {
        console.error('Get booking history error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching booking history.'
        });
    }
};