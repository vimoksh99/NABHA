const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    classLevel: { type: Number, required: true, min: 6, max: 12, index: true },
    description: { type: String, default: '' },
    icon: { type: String, default: 'BookOpen' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Subject', subjectSchema);
