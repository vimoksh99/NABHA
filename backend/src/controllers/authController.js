const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const School = require('../models/School');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const {
  createAndSendOtp,
  createAndSendLoginOtp,
  verifyOtpCode,
  verifyLoginOtp,
} = require('../services/otpService');

function signToken(user) {
  return jwt.sign(
    { userId: String(user._id || user.id), role: user.role, email: user.email },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

function sanitizeUser(user) {
  const obj = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  delete obj.passwordHash;
  obj.id = String(obj._id);
  return obj;
}

const register = asyncHandler(async (req, res) => {
  const {
    email,
    password,
    fullName,
    phone,
    preferredLanguage = 'EN',
    role: bodyRole,
    schoolId,
    classLevel,
    rollNumber,
    section,
    guardianName,
    guardianPhone,
    employeeId,
    qualification,
    specialization,
    experienceYears,
    bio,
  } = req.body;

  const role = (req.params.role || bodyRole || 'STUDENT').toUpperCase();
  if (!['ADMIN', 'TEACHER', 'STUDENT'].includes(role)) {
    throw new ApiError(400, 'Invalid role. Must be ADMIN, TEACHER, or STUDENT.');
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  if (role === 'STUDENT' && (!classLevel || Number(classLevel) < 6 || Number(classLevel) > 12)) {
    throw new ApiError(400, 'Students must select a class level between 6 and 12.');
  }

  if (schoolId) {
    const school = await School.findById(schoolId);
    if (!school) {
      throw new ApiError(404, 'Selected school does not exist.');
    }
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const userDoc = await User.create({
    email: normalizedEmail,
    passwordHash,
    role,
    fullName: fullName.trim(),
    phone: phone || '',
    preferredLanguage,
    ...(role === 'STUDENT'
      ? {
          studentProfile: {
            schoolId: schoolId || null,
            classLevel: Number(classLevel),
            rollNumber: rollNumber || '',
            section: section || 'A',
            guardianName: guardianName || '',
            guardianPhone: guardianPhone || '',
          },
        }
      : {}),
    ...(role === 'TEACHER'
      ? {
          teacherProfile: {
            schoolId: schoolId || null,
            employeeId: employeeId || '',
            qualification: qualification || '',
            specialization: specialization || '',
            experienceYears: experienceYears ? Number(experienceYears) : 0,
            bio: bio || '',
          },
        }
      : {}),
  });

  res.status(201).json({
    success: true,
    message: `${role} account registered successfully. Please login with OTP verification.`,
    data: { user: sanitizeUser(userDoc) },
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password, role: bodyRole } = req.body;
  const requestedRole = (req.params.role || bodyRole || '').toUpperCase();

  if (!['ADMIN', 'TEACHER', 'STUDENT'].includes(requestedRole)) {
    throw new ApiError(400, 'Account type (ADMIN, TEACHER, or STUDENT) is required.');
  }

  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user || user.role !== requestedRole) {
    throw new ApiError(401, 'Invalid email, password, or account type.');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Account is deactivated. Contact your school administrator.');
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    const minutesLeft = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    throw new ApiError(423, `Account temporarily locked due to failed attempts. Try again in ${minutesLeft} minute(s).`);
  }

  const passwordValid = await bcrypt.compare(password, user.passwordHash);
  if (!passwordValid) {
    const nextAttempts = user.failedLoginAttempts + 1;
    const shouldLock = nextAttempts >= env.loginMaxAttempts;
    user.failedLoginAttempts = shouldLock ? 0 : nextAttempts;
    user.lockUntil = shouldLock
      ? new Date(Date.now() + env.loginLockMinutes * 60 * 1000)
      : null;
    await user.save();
    throw new ApiError(401, 'Invalid email or password.');
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  await user.save();

  const otpMeta = await createAndSendLoginOtp({ user });

  res.status(200).json({
    success: true,
    message: `6-digit OTP generated for ${normalizedEmail}. Please verify within ${env.otpExpiryMinutes} minutes.`,
    data: {
      otpRequired: true,
      email: normalizedEmail,
      role: user.role,
      ...otpMeta,
    },
  });
});

const verifyOtp = asyncHandler(async (req, res) => {
  const { email, otp, role: bodyRole } = req.body;
  const role = (req.params.role || bodyRole || '').toUpperCase();

  if (!['ADMIN', 'TEACHER', 'STUDENT'].includes(role)) {
    throw new ApiError(400, 'Account role is required.');
  }

  await verifyLoginOtp({ email, role, otp });

  const user = await User.findOneAndUpdate(
    { email: email.toLowerCase().trim() },
    { $set: { lastLoginAt: new Date() } },
    { new: true }
  )
    .populate('studentProfile.schoolId', 'name code villageOrTown district')
    .populate('teacherProfile.schoolId', 'name code villageOrTown district');

  if (!user) throw new ApiError(404, 'User not found.');

  const token = signToken(user);

  res.status(200).json({
    success: true,
    message: 'OTP verified. Login successful.',
    data: {
      token,
      user: sanitizeUser(user),
    },
  });
});

const resendOtp = asyncHandler(async (req, res) => {
  const { email, role: bodyRole } = req.body;
  const role = (req.params.role || bodyRole || '').toUpperCase();

  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user || user.role !== role) {
    throw new ApiError(404, 'Matching account not found.');
  }
  if (!user.isActive) {
    throw new ApiError(403, 'Account is deactivated.');
  }

  const otpMeta = await createAndSendLoginOtp({ user });

  res.status(200).json({
    success: true,
    message: 'A new 6-digit OTP has been generated.',
    data: {
      email: user.email,
      role: user.role,
      ...otpMeta,
    },
  });
});

const forgotPassword = asyncHandler(async (req, res) => {
  const { email, role: bodyRole } = req.body;
  const role = (req.params.role || bodyRole || '').toUpperCase();

  if (!['ADMIN', 'TEACHER', 'STUDENT'].includes(role)) {
    throw new ApiError(400, 'Account role (ADMIN, TEACHER, or STUDENT) is required.');
  }

  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user || user.role !== role) {
    throw new ApiError(404, `No ${role.toLowerCase()} account found for that email.`);
  }
  if (!user.isActive) {
    throw new ApiError(403, 'Account is deactivated.');
  }

  const otpMeta = await createAndSendOtp({ user, purpose: 'PASSWORD_RESET' });

  res.status(200).json({
    success: true,
    message: `Password reset OTP sent for ${user.email}.`,
    data: {
      email: user.email,
      role: user.role,
      ...otpMeta,
    },
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  const { email, otp, newPassword, role: bodyRole } = req.body;
  const role = (req.params.role || bodyRole || '').toUpperCase();

  if (!['ADMIN', 'TEACHER', 'STUDENT'].includes(role)) {
    throw new ApiError(400, 'Account role is required.');
  }

  await verifyOtpCode({ email, role, otp, purpose: 'PASSWORD_RESET' });

  const passwordHash = await bcrypt.hash(newPassword, 10);
  const user = await User.findOneAndUpdate(
    { email: email.toLowerCase().trim(), role },
    {
      $set: {
        passwordHash,
        failedLoginAttempts: 0,
        lockUntil: null,
      },
    },
    { new: true }
  );

  if (!user) throw new ApiError(404, 'Matching account not found.');

  res.status(200).json({
    success: true,
    message: 'Password reset successfully. You can now sign in with your new password.',
  });
});

const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: { user: req.user },
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const { fullName, phone, preferredLanguage } = req.body;
  const updated = await User.findByIdAndUpdate(
    req.user.id,
    {
      $set: {
        ...(fullName ? { fullName: fullName.trim() } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(preferredLanguage ? { preferredLanguage } : {}),
      },
    },
    { new: true }
  )
    .populate('studentProfile.schoolId', 'name code villageOrTown district')
    .populate('teacherProfile.schoolId', 'name code villageOrTown district');

  res.status(200).json({
    success: true,
    message: 'Profile updated.',
    data: { user: sanitizeUser(updated) },
  });
});

const listPublicSchools = asyncHandler(async (req, res) => {
  const schools = await School.find({ isActive: true })
    .sort({ name: 1 })
    .select('name code villageOrTown district')
    .lean();

  res.status(200).json({
    success: true,
    data: { schools: schools.map((s) => ({ ...s, id: String(s._id) })) },
  });
});

module.exports = {
  register,
  login,
  verifyOtp,
  resendOtp,
  forgotPassword,
  resetPassword,
  getMe,
  updateProfile,
  listPublicSchools,
};
