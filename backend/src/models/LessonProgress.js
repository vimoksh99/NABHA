const mongoose = require('mongoose');

const lessonProgressSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    materialId: { type: mongoose.Schema.Types.ObjectId, ref: 'LearningMaterial', required: true },
    chapterNumber: { type: Number, default: 1 },
    isCompleted: { type: Boolean, default: false },
    timeSpentSeconds: { type: Number, default: 0 },
    completedAt: { type: Date, default: null },
    lastAccessedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

lessonProgressSchema.index({ studentId: 1, materialId: 1 }, { unique: true });

module.exports = mongoose.model('LessonProgress', lessonProgressSchema);
