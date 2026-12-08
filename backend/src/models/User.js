const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['ADMIN', 'TEACHER', 'STUDENT'], required: true, index: true },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, default: '' },
    preferredLanguage: { type: String, enum: ['EN', 'PA', 'HI'], default: 'EN' },
    isActive: { type: Boolean, default: true, index: true },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    studentProfile: {
      schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', default: null },
      classLevel: { type: Number, min: 6, max: 12 },
      rollNumber: { type: String, default: '' },
      section: { type: String, default: 'A' },
      guardianName: { type: String, default: '' },
      guardianPhone: { type: String, default: '' },
    },
    teacherProfile: {
      schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', default: null },
      employeeId: { type: String, default: '' },
      qualification: { type: String, default: '' },
      specialization: { type: String, default: '' },
      experienceYears: { type: Number, default: 0 },
      bio: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
