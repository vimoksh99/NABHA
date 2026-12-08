const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema(
  {
    questionText: { type: String, required: true, trim: true },
    questionType: {
      type: String,
      enum: ['MCQ', 'TRUE_FALSE', 'SHORT_ANSWER'],
      required: true,
    },
    options: [{ type: String }],
    correctAnswer: { type: String, required: true },
    marks: { type: Number, required: true, min: 1, default: 1 },
    explanation: { type: String, default: '' },
    difficulty: {
      type: String,
      enum: ['EASY', 'MEDIUM', 'HARD'],
      default: 'MEDIUM',
    },
  },
  { _id: true }
);

const questionBankSchema = new mongoose.Schema(
  {
    courseId: { type: String, required: true, index: true },
    teacherId: { type: String, required: true, index: true },
    examId: { type: String, default: null, index: true },
    title: { type: String, required: true, trim: true },
    classLevel: { type: Number, required: true, min: 6, max: 12, index: true },
    subjectName: { type: String, required: true, trim: true },
    chapterNumber: { type: Number, default: 1 },
    language: {
      type: String,
      enum: ['EN', 'PA', 'HI'],
      default: 'EN',
    },
    questions: [questionSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model('QuestionBank', questionBankSchema);
