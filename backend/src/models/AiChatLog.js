const mongoose = require('mongoose');

const aiChatLogSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    userRole: { type: String, enum: ['ADMIN', 'TEACHER', 'STUDENT'], required: true },
    courseId: { type: String, default: null },
    mode: {
      type: String,
      enum: ['EXPLAIN', 'PRACTICE', 'QA', 'SIMPLIFY'],
      default: 'QA',
    },
    language: { type: String, enum: ['EN', 'PA', 'HI'], default: 'EN' },
    prompt: { type: String, required: true },
    response: { type: String, required: true },
    referencedMaterialIds: [{ type: String }],
  },
  { timestamps: true }
);

module.exports = mongoose.model('AiChatLog', aiChatLogSchema);
