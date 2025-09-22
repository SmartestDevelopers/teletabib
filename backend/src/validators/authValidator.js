const { body, validationResult } = require('express-validator');
const { ValidationError } = require('../utils/errors/AppError');

// Unified User sign-up validation (supports either name or firstName+lastName)
const validateSignUp = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email address'),

  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one lowercase letter, one uppercase letter, and one number'),

  // Accept either name or firstName+lastName
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),

  body('firstName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('First name must be between 2 and 50 characters'),

  body('lastName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Last name must be between 2 and 50 characters'),

  // contact number may come as contact_number/contactNumber/phoneNumber/phone
  body(['contact_number','contactNumber','phoneNumber','phone'])
    .optional({ nullable: true })
    .isLength({ min: 6, max: 20 })
    .withMessage('Please provide a valid contact number'),

  (req, res, next) => {
    const errors = validationResult(req);
    const hasName = !!req.body.name || (!!req.body.firstName && !!req.body.lastName);
    if (!hasName) {
      errors.errors.push({ msg: 'Provide either name or firstName and lastName', param: 'name', location: 'body' });
    }
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }
    next();
  }
];

// Doctor sign-up validation
const validateDoctorSignUp = [
  body('firstName').trim().isLength({ min: 2, max: 50 }).withMessage('First name is required'),
  body('lastName').trim().isLength({ min: 2, max: 50 }).withMessage('Last name is required'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('phone').optional().isLength({ min: 6, max: 20 }).withMessage('Valid phone required'),
  body('speciality').optional().isLength({ min: 2, max: 100 }).withMessage('Speciality must be 2-100 chars'),
  body('pmdc').optional().isLength({ min: 3, max: 100 }).withMessage('PMDC must be 3-100 chars'),
  body('experience').optional().isInt({ min: 0, max: 80 }).withMessage('Experience must be 0-80'),
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }
    next();
  }
];

// User login validation
const validateSignIn = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email address'),
  
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }
    next();
  }
];

// OTP validation
const validateOTP = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email address'),
  
  body('otp')
    .isLength({ min: 6, max: 6 })
    .withMessage('OTP must be exactly 6 digits')
    .isNumeric()
    .withMessage('OTP must contain only numbers'),
  
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }
    next();
  }
];

// Email validation (for resend OTP and forgot password)
const validateEmail = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email address'),
  
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }
    next();
  }
];

module.exports = {
  validateSignUp,
  validateDoctorSignUp,
  validateSignIn,
  validateOTP,
  validateEmail
};
