const bcrypt = require('bcryptjs');
const User = require('../models/User');
const School = require('../models/School');
const Subject = require('../models/Subject');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const Examination = require('../models/Examination');
const ExamAttempt = require('../models/ExamAttempt');
const LearningMaterial = require('../models/LearningMaterial');
const DoubtThread = require('../models/DoubtThread');
const Announcement = require('../models/Announcement');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, formatPaginatedResponse } = require('../utils/pagination');

const getDashboardAnalytics = asyncHandler(async (req, res) => {
  const [
    totalStudents,
    totalTeachers,
    totalSchools,
    totalCourses,
    totalExams,
    totalEnrollments,
    examAttempts,
    studentsByClassRaw,
    materialsCount,
    openDoubtsCount,
    announcementsCount,
    materialsByLanguageRaw,
  ] = await Promise.all([
    User.countDocuments({ role: 'STUDENT' }),
    User.countDocuments({ role: 'TEACHER' }),
    School.countDocuments(),
    Course.countDocuments(),
    Examination.countDocuments(),
    Enrollment.countDocuments(),
    ExamAttempt.find({ status: { $in: ['EVALUATED', 'SUBMITTED'] } })
      .select('percentage isPassed createdAt')
      .lean(),
    User.aggregate([
      { $match: { role: 'STUDENT' } },
      { $group: { _id: '$studentProfile.classLevel', count: { $sum: 1 } } },
    ]),
    LearningMaterial.countDocuments(),
    DoubtThread.countDocuments({ status: 'OPEN' }),
    Announcement.countDocuments(),
    LearningMaterial.aggregate([
      { $group: { _id: '$language', count: { $sum: 1 } } },
    ]),
  ]);

  const avgExamPercentage =
    examAttempts.length > 0
      ? Math.round(
          (examAttempts.reduce((acc, a) => acc + a.percentage, 0) / examAttempts.length) * 100
        ) / 100
      : 0;

  const passRate =
    examAttempts.length > 0
      ? Math.round(
          (examAttempts.filter((a) => a.isPassed).length / examAttempts.length) * 10000
        ) / 100
      : 0;

  const classDistribution = [6, 7, 8, 9, 10, 11, 12].map((cls) => {
    const found = studentsByClassRaw.find((row) => row._id === cls);
    return {
      classLevel: `Class ${cls}`,
      students: found ? found.count : 0,
    };
  });

  res.status(200).json({
    success: true,
    data: {
      summary: {
        totalStudents,
        totalTeachers,
        totalSchools,
        totalCourses,
        totalExams,
        totalEnrollments,
        materialsCount,
        openDoubtsCount,
        announcementsCount,
        avgExamPercentage,
        passRate,
      },
      charts: {
        classDistribution,
        materialsByLanguage: materialsByLanguageRaw.map((m) => ({
          language: m._id,
          count: m.count,
        })),
      },
    },
  });
});

const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { role, search, isActive, classLevel } = req.query;

  const filter = {};
  if (role && ['ADMIN', 'TEACHER', 'STUDENT'].includes(role.toUpperCase())) {
    filter.role = role.toUpperCase();
  }
  if (isActive !== undefined && isActive !== '') {
    filter.isActive = isActive === 'true';
  }
  if (search) {
    const regex = new RegExp(search, 'i');
    filter.$or = [{ fullName: regex }, { email: regex }];
  }
  if (classLevel) {
    filter['studentProfile.classLevel'] = Number(classLevel);
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('-passwordHash')
      .populate('studentProfile.schoolId', 'name code villageOrTown')
      .populate('teacherProfile.schoolId', 'name code villageOrTown')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const mapped = users.map((u) => ({ ...u, id: String(u._id) }));

  res.status(200).json({
    success: true,
    data: formatPaginatedResponse(mapped, total, page, limit),
  });
});

const createUserByAdmin = asyncHandler(async (req, res) => {
  const {
    email,
    password,
    role,
    fullName,
    phone,
    preferredLanguage = 'EN',
    schoolId,
    classLevel,
    qualification,
    specialization,
  } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) throw new ApiError(409, 'Email already registered.');

  const passwordHash = await bcrypt.hash(password || 'Nabha@1234', 10);
  const targetRole = role.toUpperCase();

  const created = await User.create({
    email: normalizedEmail,
    passwordHash,
    role: targetRole,
    fullName,
    phone: phone || '',
    preferredLanguage,
    ...(targetRole === 'STUDENT'
      ? {
          studentProfile: {
            schoolId: schoolId || null,
            classLevel: Number(classLevel || 10),
          },
        }
      : {}),
    ...(targetRole === 'TEACHER'
      ? {
          teacherProfile: {
            schoolId: schoolId || null,
            qualification: qualification || '',
            specialization: specialization || '',
          },
        }
      : {}),
  });

  const obj = created.toObject();
  delete obj.passwordHash;
  obj.id = String(obj._id);

  res.status(201).json({
    success: true,
    message: `${targetRole} created successfully.`,
    data: { user: obj },
  });
});

const toggleUserStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (id === req.user.id) {
    throw new ApiError(400, 'You cannot deactivate your own administrator account.');
  }

  const user = await User.findById(id);
  if (!user) throw new ApiError(404, 'User not found.');

  user.isActive = !user.isActive;
  await user.save();

  res.status(200).json({
    success: true,
    message: `User ${user.isActive ? 'activated' : 'deactivated'}.`,
    data: { user: { id: String(user._id), email: user.email, fullName: user.fullName, role: user.role, isActive: user.isActive } },
  });
});

const deleteUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (id === req.user.id) {
    throw new ApiError(400, 'Cannot delete your own account.');
  }
  await User.findByIdAndDelete(id);
  res.status(200).json({ success: true, message: 'User deleted successfully.' });
});

// Schools CRUD
const listSchools = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { search } = req.query;
  const filter = search
    ? {
        $or: [
          { name: new RegExp(search, 'i') },
          { villageOrTown: new RegExp(search, 'i') },
          { code: new RegExp(search, 'i') },
        ],
      }
    : {};

  const [schools, total] = await Promise.all([
    School.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    School.countDocuments(filter),
  ]);

  const enriched = await Promise.all(
    schools.map(async (s) => {
      const [students, teachers] = await Promise.all([
        User.countDocuments({ role: 'STUDENT', 'studentProfile.schoolId': s._id }),
        User.countDocuments({ role: 'TEACHER', 'teacherProfile.schoolId': s._id }),
      ]);
      return { ...s, id: String(s._id), _count: { students, teachers } };
    })
  );

  res.status(200).json({
    success: true,
    data: formatPaginatedResponse(enriched, total, page, limit),
  });
});

const createSchool = asyncHandler(async (req, res) => {
  const { name, code, villageOrTown, district = 'Patiala', state = 'Punjab', address, contactPhone, principalName } = req.body;
  const school = await School.create({ name, code, villageOrTown, district, state, address, contactPhone, principalName });
  res.status(201).json({ success: true, message: 'School registered successfully.', data: { school } });
});

const updateSchool = asyncHandler(async (req, res) => {
  const school = await School.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (!school) throw new ApiError(404, 'School not found.');
  res.status(200).json({ success: true, message: 'School updated.', data: { school } });
});

const deleteSchool = asyncHandler(async (req, res) => {
  await School.findByIdAndDelete(req.params.id);
  res.status(200).json({ success: true, message: 'School deleted.' });
});

// Subjects CRUD
const listSubjects = asyncHandler(async (req, res) => {
  const { classLevel, search } = req.query;
  const filter = {};
  if (classLevel) filter.classLevel = Number(classLevel);
  if (search) filter.name = new RegExp(search, 'i');

  const subjects = await Subject.find(filter).sort({ classLevel: 1, name: 1 }).lean();
  res.status(200).json({
    success: true,
    data: { subjects: subjects.map((s) => ({ ...s, id: String(s._id) })) },
  });
});

const createSubject = asyncHandler(async (req, res) => {
  const { name, code, classLevel, description, icon } = req.body;
  const subject = await Subject.create({ name, code, classLevel: Number(classLevel), description, icon });
  res.status(201).json({ success: true, message: 'Subject created.', data: { subject } });
});

const deleteSubject = asyncHandler(async (req, res) => {
  await Subject.findByIdAndDelete(req.params.id);
  res.status(200).json({ success: true, message: 'Subject deleted.' });
});

module.exports = {
  getDashboardAnalytics,
  listUsers,
  createUserByAdmin,
  toggleUserStatus,
  deleteUser,
  listSchools,
  createSchool,
  updateSchool,
  deleteSchool,
  listSubjects,
  createSubject,
  deleteSubject,
};
