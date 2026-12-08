const mongoose = require('mongoose');

const assignmentSchema = new mongoose.Schema(
  {
    courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    chapterNumber: { type: Number, default: 1 },
    maxMarks: { type: Number, default: 100 },
    dueDate: { type: Date, required: true, index: true },
    attachmentUrl: { type: String, default: '' },
    language: { type: String, enum: ['EN', 'PA', 'HI'], default: 'EN' },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Assignment', assignmentSchema);
