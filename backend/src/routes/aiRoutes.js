const express = require('express');
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const aiController = require('../controllers/aiController');

const router = express.Router();

const aiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  message: { success: false, message: 'AI Assistant rate limit reached. Please wait a few minutes.' },
});

router.use(authenticate);

router.post(
  '/ask',
  aiLimiter,
  [body('prompt').trim().notEmpty().withMessage('Please enter a question or topic.')],
  validate,
  aiController.askAi
);

router.get('/history', aiController.getAiHistory);

module.exports = router;
