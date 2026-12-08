const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const communicationController = require('../controllers/communicationController');

const router = express.Router();
router.use(authenticate);

router.get('/teachers', communicationController.listTeachers);

// Doubts
router.get('/doubts', communicationController.listDoubts);
router.post(
  '/doubts',
  [
    body('title').trim().notEmpty().withMessage('Question title is required'),
    body('question').trim().notEmpty().withMessage('Question details are required'),
  ],
  validate,
  communicationController.createDoubt
);
router.post(
  '/doubts/:id/reply',
  [body('message').trim().notEmpty().withMessage('Reply message is required')],
  validate,
  communicationController.replyToDoubt
);

// Announcements
router.get('/announcements', communicationController.listAnnouncements);
router.post(
  '/announcements',
  authorize('ADMIN', 'TEACHER'),
  [
    body('title').trim().notEmpty().withMessage('Announcement title is required'),
    body('message').trim().notEmpty().withMessage('Announcement message is required'),
  ],
  validate,
  communicationController.createAnnouncement
);

// Notifications
router.get('/notifications', communicationController.listNotifications);
router.patch('/notifications/:id/read', communicationController.markNotificationRead);

module.exports = router;
