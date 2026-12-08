const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const upload = require('../middleware/upload');
const { authenticate, authorize } = require('../middleware/auth');
const assignmentController = require('../controllers/assignmentController');

const router = express.Router();
router.use(authenticate);

router.get('/', assignmentController.listAssignments);

router.post(
  '/',
  authorize('ADMIN', 'TEACHER'),
  upload.single('attachment'),
  [
    body('courseId').notEmpty().withMessage('Course ID is required'),
    body('title').trim().notEmpty().withMessage('Assignment title is required'),
    body('description').trim().notEmpty().withMessage('Assignment description is required'),
    body('dueDate').isISO8601().withMessage('Valid due date is required'),
  ],
  validate,
  assignmentController.createAssignment
);

router.post(
  '/:id/submit',
  authorize('STUDENT'),
  upload.single('file'),
  assignmentController.submitAssignment
);

router.get(
  '/:id/submissions',
  authorize('ADMIN', 'TEACHER'),
  assignmentController.listAssignmentSubmissions
);

router.put(
  '/submissions/:submissionId/grade',
  authorize('ADMIN', 'TEACHER'),
  [body('marksObtained').isFloat({ min: 0 }).withMessage('Valid marks required')],
  validate,
  assignmentController.gradeSubmission
);

module.exports = router;
