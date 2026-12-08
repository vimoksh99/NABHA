const mongoose = require('mongoose');

const schoolSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    villageOrTown: { type: String, required: true, trim: true },
    district: { type: String, default: 'Patiala', trim: true },
    state: { type: String, default: 'Punjab', trim: true },
    address: { type: String, default: '' },
    contactPhone: { type: String, default: '' },
    principalName: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('School', schoolSchema);
