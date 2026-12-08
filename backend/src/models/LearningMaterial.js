const mongoose = require('mongoose');

const learningMaterialSchema = new mongoose.Schema(
  {
    courseId: { type: String, required: true, index: true },
    teacherId: { type: String, required: true, index: true },
    classLevel: { type: Number, required: true, min: 6, max: 12, index: true },
    subjectName: { type: String, required: true, trim: true, index: true },
    chapterNumber: { type: Number, required: true, min: 1 },
    chapterTitle: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    materialType: {
      type: String,
      enum: ['PDF', 'VIDEO', 'IMAGE', 'NOTES', 'ACTIVITY', 'DIAGRAM'],
      required: true,
      index: true,
    },
    language: {
      type: String,
      enum: ['EN', 'PA', 'HI'],
      default: 'EN',
      index: true,
    },
    fileUrl: { type: String, default: '' },
    externalUrl: { type: String, default: '' },
    textContent: { type: String, default: '' },
    tags: [{ type: String, trim: true }],
    embedding: {
      type: [Number],
      default: [],
      select: false,
    },
    isPublished: { type: Boolean, default: true },
    viewCount: { type: Number, default: 0 },
    downloadCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

learningMaterialSchema.index(
  {
    title: 'text',
    description: 'text',
    chapterTitle: 'text',
    subjectName: 'text',
    textContent: 'text',
  },
  {
    default_language: 'none',
    language_override: 'textIndexLang',
  }
);

module.exports = mongoose.model('LearningMaterial', learningMaterialSchema);
