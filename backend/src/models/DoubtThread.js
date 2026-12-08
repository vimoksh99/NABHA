const mongoose = require('mongoose');

const replySchema = new mongoose.Schema(
  {
    senderId: { type: String, required: true },
    senderName: { type: String, required: true },
    senderRole: { type: String, enum: ['ADMIN', 'TEACHER', 'STUDENT'], required: true },
    message: { type: String, required: true, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const doubtThreadSchema = new mongoose.Schema(
  {
    courseId: { type: String, default: null, index: true },
    courseTitle: { type: String, default: '' },
    teacherId: { type: String, default: null, index: true },
    teacherName: { type: String, default: '' },
    materialId: { type: String, default: null },
    studentId: { type: String, required: true, index: true },
    studentName: { type: String, required: true },
    classLevel: { type: Number, required: true, min: 6, max: 12 },
    subjectName: { type: String, default: 'General' },
    title: { type: String, required: true, trim: true },
    question: { type: String, required: true, trim: true },
    language: { type: String, enum: ['EN', 'PA', 'HI'], default: 'EN' },
    status: {
      type: String,
      enum: ['OPEN', 'ANSWERED', 'RESOLVED'],
      default: 'OPEN',
      index: true,
    },
    replies: [replySchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model('DoubtThread', doubtThreadSchema);
