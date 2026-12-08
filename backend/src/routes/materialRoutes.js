const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const upload = require('../middleware/upload');
const { authenticate, authorize } = require('../middleware/auth');
const materialController = require('../controllers/materialController');

const router = express.Router();
router.use(authenticate);

router.get('/', materialController.listMaterials);

router.post(
  '/',
  authorize('ADMIN', 'TEACHER'),
  upload.single('file'),
  [
    body('courseId').notEmpty().withMessage('Course ID is required'),
    body('chapterTitle').trim().notEmpty().withMessage('Chapter title is required'),
    body('title').trim().notEmpty().withMessage('Material title is required'),
    body('materialType')
      .isIn(['PDF', 'VIDEO', 'IMAGE', 'NOTES', 'ACTIVITY', 'DIAGRAM'])
      .withMessage('Invalid material type'),
  ],
  validate,
  materialController.createMaterial
);

router.post('/:id/track', materialController.trackMaterialAction);
router.delete('/:id', authorize('ADMIN', 'TEACHER'), materialController.deleteMaterial);

module.exports = router;
