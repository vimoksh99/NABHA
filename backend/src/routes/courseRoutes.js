const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const courseController = require('../controllers/courseController');

const router = express.Router();
router.use(authenticate);

router.get('/', courseController.listCourses);
router.get('/:id', courseController.getCourseById);

router.post(
  '/',
  authorize('ADMIN', 'TEACHER'),
  [
    body('title').trim().notEmpty().withMessage('Course title is required'),
    body('code').trim().notEmpty().withMessage('Course code is required'),
    body('classLevel').isInt({ min: 6, max: 12 }).withMessage('Class must be between 6 and 12'),
    body('subjectId').notEmpty().withMessage('Subject ID is required'),
  ],
  validate,
  courseController.createCourse
);

router.put('/:id', authorize('ADMIN', 'TEACHER'), courseController.updateCourse);
router.delete('/:id', authorize('ADMIN', 'TEACHER'), courseController.deleteCourse);
router.post('/:id/enroll', authorize('STUDENT'), courseController.enrollInCourse);

module.exports = router;
