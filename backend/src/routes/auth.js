const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const otpController = require('../controllers/otpController');
const passwordController = require('../controllers/passwordController');
const auth = require('../middleware/auth');
const { authenticateToken } = require('../middleware/auth'); 
const { validateSignUp, validateDoctorSignUp, validateSignIn, validateOTP, validateEmail } = require('../validators/authValidator');

// Routes:
// Use otpController for OTP-related routes
router.post('/sign-up', validateSignUp, otpController.signUp);
router.post('/verify-otp', validateOTP, otpController.verifyOTP);
router.post('/resend-otp', validateEmail, otpController.resendOTP);

// Use authController for authentication routes
router.post('/sign-in', validateSignIn, authController.handleSignIn);
router.post('/logout', authController.logout);
router.delete('/delete-account', authenticateToken, authController.softDeleteAccount);

// Doctor-specific signup route
router.post('/doctor-signup', validateDoctorSignUp, otpController.doctorSignUp);

// Use passwordController for password-related routes
router.post('/forgot-password', passwordController.forgotPassword);
router.post('/reset-password', passwordController.resetPassword);

// Debug routes - these should use otpController
router.get('/debug/otp-status', otpController.checkOTPStatus); // Check specific OTP status
router.delete('/debug/clear-otps', otpController.clearTempStorage); // Clear all temp data
router.post('/debug/set-test-otp', otpController.setTestData); // Set test data

module.exports = router;