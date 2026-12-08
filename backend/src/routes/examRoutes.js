const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const examController = require('../controllers/examController');

const router = express.Router();
router.use(authenticate);

router.get('/', examController.listExams);
router.get('/my-results', authorize('STUDENT'), examController.listMyResults);

router.post(
  '/',
  authorize('ADMIN', 'TEACHER'),
  [
    body('courseId').notEmpty().withMessage('Course ID is required'),
    body('title').trim().notEmpty().withMessage('Exam title is required'),
    body('questions').isArray({ min: 1 }).withMessage('At least one question is required'),
  ],
  validate,
  examController.createExam
);

router.post('/:id/start', authorize('STUDENT'), examController.startExamAttempt);
router.post('/attempts/:attemptId/submit', authorize('STUDENT'), examController.submitExamAttempt);
router.put(
  '/attempts/:attemptId/grade',
  authorize('ADMIN', 'TEACHER'),
  examController.gradeExamAttempt
);
router.post('/:id/push', authorize('ADMIN', 'TEACHER'), examController.pushExamToStudents);
router.get('/:id/reports', authorize('ADMIN', 'TEACHER'), examController.getExamReports);
router.delete('/:id', authorize('ADMIN', 'TEACHER'), examController.deleteExam);

module.exports = router;
