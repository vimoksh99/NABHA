const express = require('express');
const authRoutes = require('./authRoutes');
const adminRoutes = require('./adminRoutes');
const courseRoutes = require('./courseRoutes');
const materialRoutes = require('./materialRoutes');
const assignmentRoutes = require('./assignmentRoutes');
const examRoutes = require('./examRoutes');
const progressRoutes = require('./progressRoutes');
const communicationRoutes = require('./communicationRoutes');
const aiRoutes = require('./aiRoutes');

const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'Nabha Vidya API v1',
    status: 'healthy',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/admin', adminRoutes);
router.use('/courses', courseRoutes);
router.use('/materials', materialRoutes);
router.use('/assignments', assignmentRoutes);
router.use('/exams', examRoutes);
router.use('/progress', progressRoutes);
router.use('/communication', communicationRoutes);
router.use('/ai', aiRoutes);

module.exports = router;
