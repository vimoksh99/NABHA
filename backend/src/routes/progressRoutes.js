const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const progressController = require('../controllers/progressController');

const router = express.Router();
router.use(authenticate);

router.post(
  '/lesson',
  authorize('STUDENT'),
  [
    body('courseId').notEmpty().withMessage('Course ID is required'),
    body('materialId').notEmpty().withMessage('Material ID is required'),
  ],
  validate,
  progressController.markLessonProgress
);

router.get('/student', authorize('STUDENT'), progressController.getStudentAnalytics);
router.get('/teacher', authorize('ADMIN', 'TEACHER'), progressController.getTeacherStudentPerformance);
router.get('/students/all', authorize('ADMIN', 'TEACHER'), progressController.getAllStudentsDirectory);

module.exports = router;
