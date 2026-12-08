const express = require('express');
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const authController = require('../controllers/authController');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts. Please try again later.' },
});

router.get('/schools', authController.listPublicSchools);

router.post(
  '/register/:role?',
  authLimiter,
  [
    body('email').isEmail().withMessage('Valid email address is required'),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters long'),
    body('fullName').trim().notEmpty().withMessage('Full name is required'),
    body('preferredLanguage')
      .optional()
      .isIn(['EN', 'PA', 'HI'])
      .withMessage('Language must be EN, PA, or HI'),
  ],
  validate,
  authController.register
);

router.post(
  '/login/:role?',
  authLimiter,
  [
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  validate,
  authController.login
);

router.post(
  '/verify-otp/:role?',
  authLimiter,
  [
    body('email').isEmail().withMessage('Valid email is required'),
    body('otp')
      .isLength({ min: 6, max: 6 })
      .isNumeric()
      .withMessage('6-digit numeric OTP is required'),
  ],
  validate,
  authController.verifyOtp
);

router.post(
  '/resend-otp/:role?',
  authLimiter,
  [body('email').isEmail().withMessage('Valid email is required')],
  validate,
  authController.resendOtp
);

router.post(
  '/forgot-password/:role?',
  authLimiter,
  [body('email').isEmail().withMessage('Valid email is required')],
  validate,
  authController.forgotPassword
);

router.post(
  '/reset-password/:role?',
  authLimiter,
  [
    body('email').isEmail().withMessage('Valid email is required'),
    body('otp')
      .isLength({ min: 6, max: 6 })
      .isNumeric()
      .withMessage('6-digit numeric OTP is required'),
    body('newPassword')
      .isLength({ min: 6 })
      .withMessage('New password must be at least 6 characters long'),
  ],
  validate,
  authController.resetPassword
);

router.get('/me', authenticate, authController.getMe);
router.put('/profile', authenticate, authController.updateProfile);

module.exports = router;
