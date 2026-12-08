const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const Assignment = require('../models/Assignment');
const Examination = require('../models/Examination');
const LessonProgress = require('../models/LessonProgress');
const LearningMaterial = require('../models/LearningMaterial');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, formatPaginatedResponse } = require('../utils/pagination');
const { notifyUsers } = require('../services/notificationService');

const listCourses = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { classLevel, subjectId, language, search, mine } = req.query;

  const filter = {};
  if (classLevel) filter.classLevel = Number(classLevel);
  if (subjectId) filter.subjectId = subjectId;
  if (language) filter.language = language.toUpperCase();
  if (search) {
    const regex = new RegExp(search, 'i');
    filter.$or = [{ title: regex }, { code: regex }, { description: regex }];
  }

  if (mine === 'true') {
    if (req.user.role === 'TEACHER') {
      filter.teacherId = req.user.id;
    } else if (req.user.role === 'STUDENT') {
      const myEnrollments = await Enrollment.find({ studentId: req.user.id }).select('courseId').lean();
      filter._id = { $in: myEnrollments.map((e) => e.courseId) };
    }
  } else if (req.user.role === 'STUDENT') {
    filter.isPublished = true;
  }

  const [courses, total] = await Promise.all([
    Course.find(filter)
      .populate('subjectId', 'name code classLevel icon')
      .populate('teacherId', 'fullName email')
      .populate('schoolId', 'name villageOrTown')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Course.countDocuments(filter),
  ]);

  let enrolledMap = {};
  if (req.user.role === 'STUDENT') {
    const enrollments = await Enrollment.find({ studentId: req.user.id }).lean();
    enrolledMap = Object.fromEntries(enrollments.map((e) => [String(e.courseId), e]));
  }

  const enriched = await Promise.all(
    courses.map(async (c) => {
      const enrollmentsCount = await Enrollment.countDocuments({ courseId: c._id });
      return {
        ...c,
        id: String(c._id),
        subject: c.subjectId,
        teacher: { user: c.teacherId },
        school: c.schoolId,
        _count: { enrollments: enrollmentsCount },
        enrollment: enrolledMap[String(c._id)] || null,
      };
    })
  );

  res.status(200).json({
    success: true,
    data: formatPaginatedResponse(enriched, total, page, limit),
  });
});

const getCourseById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const course = await Course.findById(id)
    .populate('subjectId', 'name code classLevel')
    .populate('teacherId', 'fullName email')
    .populate('schoolId', 'name villageOrTown')
    .lean();

  if (!course) throw new ApiError(404, 'Course not found.');

  const [materials, assignments, exams] = await Promise.all([
    LearningMaterial.find({ courseId: id }).sort({ chapterNumber: 1, createdAt: 1 }).lean(),
    Assignment.find({ courseId: id }).sort({ dueDate: 1 }).lean(),
    Examination.find({ courseId: id }).sort({ createdAt: -1 }).lean(),
  ]);

  let enrollment = null;
  let completedMaterialIds = [];
  if (req.user.role === 'STUDENT') {
    enrollment = await Enrollment.findOne({ studentId: req.user.id, courseId: id }).lean();
    const progress = await LessonProgress.find({
      studentId: req.user.id,
      courseId: id,
      isCompleted: true,
    })
      .select('materialId')
      .lean();
    completedMaterialIds = progress.map((p) => String(p.materialId));
  }

  res.status(200).json({
    success: true,
    data: {
      course: {
        ...course,
        id: String(course._id),
        subject: course.subjectId,
        teacher: { user: course.teacherId },
        assignments,
        exams,
      },
      materials,
      enrollment,
      completedMaterialIds,
    },
  });
});

const createCourse = asyncHandler(async (req, res) => {
  const {
    title,
    code,
    description,
    classLevel,
    subjectId,
    teacherId,
    schoolId,
    language = 'EN',
    totalChapters = 1,
  } = req.body;

  const resolvedTeacherId = req.user.role === 'TEACHER' ? req.user.id : teacherId;
  if (!resolvedTeacherId) {
    throw new ApiError(400, 'A teacher must be assigned to the course.');
  }

  const course = await Course.create({
    title,
    code,
    description,
    classLevel: Number(classLevel),
    subjectId,
    teacherId: resolvedTeacherId,
    schoolId: schoolId || null,
    language,
    totalChapters: Number(totalChapters),
  });

  const matchingStudents = await User.find({
    role: 'STUDENT',
    'studentProfile.classLevel': Number(classLevel),
  })
    .select('_id')
    .lean();

  await notifyUsers({
    userIds: matchingStudents.map((s) => String(s._id)),
    title: `New Class ${classLevel} Course Available`,
    message: `${course.title} (${course.code}) has been published.`,
    type: 'MATERIAL',
    metadata: { courseId: String(course._id) },
  });

  res.status(201).json({
    success: true,
    message: 'Course created successfully.',
    data: { course: { ...course.toObject(), id: String(course._id) } },
  });
});

const updateCourse = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await Course.findById(id);
  if (!existing) throw new ApiError(404, 'Course not found.');

  if (req.user.role === 'TEACHER' && String(existing.teacherId) !== req.user.id) {
    throw new ApiError(403, 'You can only modify courses assigned to you.');
  }

  const updated = await Course.findByIdAndUpdate(id, req.body, { new: true });
  res.status(200).json({
    success: true,
    message: 'Course updated successfully.',
    data: { course: updated },
  });
});

const deleteCourse = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await Course.findById(id);
  if (!existing) throw new ApiError(404, 'Course not found.');

  if (req.user.role === 'TEACHER' && String(existing.teacherId) !== req.user.id) {
    throw new ApiError(403, 'You can only delete your own courses.');
  }

  await Course.findByIdAndDelete(id);
  await LearningMaterial.deleteMany({ courseId: id });
  await Enrollment.deleteMany({ courseId: id });

  res.status(200).json({ success: true, message: 'Course deleted.' });
});

const enrollInCourse = asyncHandler(async (req, res) => {
  const { id: courseId } = req.params;
  if (req.user.role !== 'STUDENT') {
    throw new ApiError(403, 'Only students can enroll in courses.');
  }

  const course = await Course.findById(courseId);
  if (!course) throw new ApiError(404, 'Course not found.');

  const enrollment = await Enrollment.findOneAndUpdate(
    { studentId: req.user.id, courseId },
    { $set: { status: 'ACTIVE' } },
    { upsert: true, new: true }
  );

  res.status(201).json({
    success: true,
    message: `Enrolled in ${course.title}.`,
    data: { enrollment },
  });
});

module.exports = {
  listCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse,
  enrollInCourse,
};
