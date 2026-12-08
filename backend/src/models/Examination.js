const mongoose = require('mongoose');

const examinationSchema = new mongoose.Schema(
  {
    courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    classLevel: { type: Number, required: true, min: 6, max: 12, index: true },
    durationMinutes: { type: Number, default: 30 },
    totalMarks: { type: Number, default: 100 },
    passingMarks: { type: Number, default: 35 },
    questionBankId: { type: mongoose.Schema.Types.ObjectId, ref: 'QuestionBank', default: null },
    scheduledStart: { type: Date, default: null },
    scheduledEnd: { type: Date, default: null },
    isPublished: { type: Boolean, default: true },
    autoEvaluate: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Examination', examinationSchema);
