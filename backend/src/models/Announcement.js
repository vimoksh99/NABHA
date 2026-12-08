const mongoose = require('mongoose');

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    targetRole: {
      type: String,
      enum: ['ALL', 'STUDENT', 'TEACHER'],
      default: 'ALL',
      index: true,
    },
    classLevel: { type: Number, min: 6, max: 12, default: null },
    courseId: { type: String, default: null },
    schoolId: { type: String, default: null },
    authorId: { type: String, required: true },
    authorName: { type: String, required: true },
    authorRole: { type: String, enum: ['ADMIN', 'TEACHER'], required: true },
    priority: {
      type: String,
      enum: ['NORMAL', 'IMPORTANT', 'URGENT'],
      default: 'NORMAL',
    },
    language: { type: String, enum: ['EN', 'PA', 'HI'], default: 'EN' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Announcement', announcementSchema);
