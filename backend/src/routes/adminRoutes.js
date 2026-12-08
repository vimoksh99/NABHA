const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const adminController = require('../controllers/adminController');

const router = express.Router();

// Subjects can be listed by all authenticated roles (Teachers/Students need subjects for filters/creation)
router.get('/subjects', authenticate, adminController.listSubjects);
router.get('/schools', authenticate, adminController.listSchools);

// Admin-only routes
router.use(authenticate, authorize('ADMIN'));

router.get('/analytics', adminController.getDashboardAnalytics);

router.get('/users', adminController.listUsers);
router.post(
  '/users',
  [
    body('email').isEmail().withMessage('Valid email required'),
    body('fullName').notEmpty().withMessage('Full name required'),
    body('role').isIn(['ADMIN', 'TEACHER', 'STUDENT']).withMessage('Invalid role'),
  ],
  validate,
  adminController.createUserByAdmin
);
router.patch('/users/:id/toggle-status', adminController.toggleUserStatus);
router.delete('/users/:id', adminController.deleteUser);

router.post(
  '/schools',
  [
    body('name').notEmpty().withMessage('School name is required'),
    body('code').notEmpty().withMessage('School code is required'),
    body('villageOrTown').notEmpty().withMessage('Village or town is required'),
  ],
  validate,
  adminController.createSchool
);
router.put('/schools/:id', adminController.updateSchool);
router.delete('/schools/:id', adminController.deleteSchool);

router.post(
  '/subjects',
  [
    body('name').notEmpty().withMessage('Subject name is required'),
    body('code').notEmpty().withMessage('Subject code is required'),
    body('classLevel').isInt({ min: 6, max: 12 }).withMessage('Class must be between 6 and 12'),
  ],
  validate,
  adminController.createSubject
);
router.delete('/subjects/:id', adminController.deleteSubject);

module.exports = router;
