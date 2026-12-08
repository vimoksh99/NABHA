const Enrollment = require('../models/Enrollment');
const ExamAttempt = require('../models/ExamAttempt');
const AssignmentSubmission = require('../models/AssignmentSubmission');
const LessonProgress = require('../models/LessonProgress');
const LearningMaterial = require('../models/LearningMaterial');
const Course = require('../models/Course');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const markLessonProgress = asyncHandler(async (req, res) => {
  const { courseId, materialId, chapterNumber = 1, isCompleted = true, timeSpentSeconds = 0 } = req.body;

  if (req.user.role !== 'STUDENT') {
    throw new ApiError(403, 'Only students can track lesson progress.');
  }

  const studentId = req.user.id;

  await Enrollment.findOneAndUpdate(
    { studentId, courseId },
    { $setOnInsert: { studentId, courseId, status: 'ACTIVE' } },
    { upsert: true, new: true }
  );

  const progress = await LessonProgress.findOneAndUpdate(
    { studentId, materialId },
    {
      $set: {
        courseId,
        chapterNumber: Number(chapterNumber),
        isCompleted: Boolean(isCompleted),
        completedAt: isCompleted ? new Date() : null,
        lastAccessedAt: new Date(),
      },
      $inc: { timeSpentSeconds: Number(timeSpentSeconds || 0) },
    },
    { upsert: true, new: true }
  );

  const [totalMaterials, completedCount] = await Promise.all([
    LearningMaterial.countDocuments({ courseId: String(courseId), isPublished: true }),
    LessonProgress.countDocuments({ studentId, courseId, isCompleted: true }),
  ]);

  const progressPercent =
    totalMaterials > 0
      ? Math.min(100, Math.round((completedCount / totalMaterials) * 10000) / 100)
      : 0;

  const enrollment = await Enrollment.findOneAndUpdate(
    { studentId, courseId },
    {
      $set: {
        completedLessonsCount: completedCount,
        progressPercent,
        status: progressPercent >= 100 ? 'COMPLETED' : 'ACTIVE',
      },
    },
    { new: true }
  );

  res.status(200).json({
    success: true,
    message: 'Learning progress updated.',
    data: { progress, enrollment },
  });
});

const getStudentAnalytics = asyncHandler(async (req, res) => {
  if (req.user.role !== 'STUDENT') {
    throw new ApiError(403, 'Student profile required.');
  }

  const studentId = req.user.id;

  const [enrollments, examAttempts, submissionsCount, completedLessonsCount] = await Promise.all([
    Enrollment.find({ studentId })
      .populate({
        path: 'courseId',
        populate: { path: 'subjectId', select: 'name' },
      })
      .lean(),
    ExamAttempt.find({ studentId, status: { $ne: 'IN_PROGRESS' } })
      .populate({
        path: 'examId',
        populate: { path: 'courseId', populate: { path: 'subjectId', select: 'name' } },
      })
      .sort({ submittedAt: 1 })
      .lean(),
    AssignmentSubmission.countDocuments({ studentId }),
    LessonProgress.countDocuments({ studentId, isCompleted: true }),
  ]);

  const avgScore =
    examAttempts.length > 0
      ? Math.round(
          (examAttempts.reduce((acc, a) => acc + a.percentage, 0) / examAttempts.length) * 100
        ) / 100
      : 0;

  const avgCourseProgress =
    enrollments.length > 0
      ? Math.round(
          (enrollments.reduce((acc, e) => acc + e.progressPercent, 0) / enrollments.length) * 100
        ) / 100
      : 0;

  const subjectStatsMap = {};
  for (const att of examAttempts) {
    const subName = att.examId?.courseId?.subjectId?.name || 'General';
    if (!subjectStatsMap[subName]) {
      subjectStatsMap[subName] = { subject: subName, totalPct: 0, count: 0 };
    }
    subjectStatsMap[subName].totalPct += att.percentage;
    subjectStatsMap[subName].count += 1;
  }

  const subjectPerformance = Object.values(subjectStatsMap).map((s) => ({
    subject: s.subject,
    averagePercentage: Math.round((s.totalPct / s.count) * 100) / 100,
    attempts: s.count,
  }));

  res.status(200).json({
    success: true,
    data: {
      summary: {
        enrolledCourses: enrollments.length,
        completedLessons: completedLessonsCount,
        examsAttempted: examAttempts.length,
        assignmentsSubmitted: submissionsCount,
        averageExamScore: avgScore,
        averageCourseCompletion: avgCourseProgress,
      },
      courseProgress: enrollments.map((e) => ({
        courseId: String(e.courseId?._id || ''),
        courseTitle: e.courseId?.title || 'Course',
        subject: e.courseId?.subjectId?.name || 'Subject',
        progressPercent: e.progressPercent,
        status: e.status,
      })),
      subjectPerformance,
      examHistory: examAttempts.map((a) => ({
        id: String(a._id),
        examTitle: a.examId?.title || 'Exam',
        subject: a.examId?.courseId?.subjectId?.name || 'Subject',
        percentage: a.percentage,
        totalMarksObtained: a.totalMarksObtained,
        totalMarks: a.examId?.totalMarks || 0,
        isPassed: a.isPassed,
        submittedAt: a.submittedAt,
      })),
    },
  });
});

const getTeacherStudentPerformance = asyncHandler(async (req, res) => {
  if (req.user.role !== 'TEACHER' && req.user.role !== 'ADMIN') {
    throw new ApiError(403, 'Teacher or Admin access required.');
  }

  const courseFilter = req.user.role === 'TEACHER' ? { teacherId: req.user.id } : {};
  const courses = await Course.find(courseFilter).lean();

  const studentInsights = [];
  for (const course of courses) {
    const enrollments = await Enrollment.find({ courseId: course._id })
      .populate('studentId', 'fullName email studentProfile')
      .lean();

    for (const enr of enrollments) {
      if (!enr.studentId) continue;
      const attempts = await ExamAttempt.find({
        studentId: enr.studentId._id,
        status: { $ne: 'IN_PROGRESS' },
      })
        .select('percentage')
        .lean();

      const avgExamPct =
        attempts.length > 0
          ? Math.round(
              (attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length) * 100
            ) / 100
          : null;

      const needsSupport =
        enr.progressPercent < 30 || (avgExamPct !== null && avgExamPct < 40);

      studentInsights.push({
        studentId: String(enr.studentId._id),
        studentName: enr.studentId.fullName,
        studentEmail: enr.studentId.email,
        classLevel: enr.studentId.studentProfile?.classLevel || course.classLevel,
        courseId: String(course._id),
        courseTitle: course.title,
        progressPercent: enr.progressPercent,
        averageExamScore: avgExamPct,
        needsSupport,
      });
    }
  }

  res.status(200).json({
    success: true,
    data: {
      totalCourses: courses.length,
      studentInsights,
    },
  });
});

const getAllStudentsDirectory = asyncHandler(async (req, res) => {
  if (req.user.role !== 'TEACHER' && req.user.role !== 'ADMIN') {
    throw new ApiError(403, 'Teacher or Admin access required.');
  }

  const { classLevel, search } = req.query;
  const filter = { role: 'STUDENT', isActive: true };
  if (classLevel) filter['studentProfile.classLevel'] = Number(classLevel);
  if (search) {
    const regex = new RegExp(search, 'i');
    filter.$or = [{ fullName: regex }, { email: regex }, { 'studentProfile.rollNumber': regex }];
  }

  const students = await User.find(filter)
    .select('fullName email preferredLanguage studentProfile createdAt')
    .populate('studentProfile.schoolId', 'name villageOrTown')
    .sort({ 'studentProfile.classLevel': 1, fullName: 1 })
    .lean();

  const directory = await Promise.all(
    students.map(async (st) => {
      const [enrollments, completedLessons, attempts] = await Promise.all([
        Enrollment.find({ studentId: st._id }).select('progressPercent').lean(),
        LessonProgress.countDocuments({ studentId: st._id, isCompleted: true }),
        ExamAttempt.find({ studentId: st._id, status: { $ne: 'IN_PROGRESS' } })
          .select('percentage')
          .lean(),
      ]);

      const avgCourseProgress =
        enrollments.length > 0
          ? Math.round(
              (enrollments.reduce((sum, e) => sum + e.progressPercent, 0) / enrollments.length) * 100
            ) / 100
          : 0;

      const avgExamScore =
        attempts.length > 0
          ? Math.round(
              (attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length) * 100
            ) / 100
          : null;

      return {
        id: String(st._id),
        fullName: st.fullName,
        email: st.email,
        preferredLanguage: st.preferredLanguage,
        classLevel: st.studentProfile?.classLevel || 10,
        rollNumber: st.studentProfile?.rollNumber || '—',
        schoolName: st.studentProfile?.schoolId?.name || 'Nabha Vidya',
        villageOrTown: st.studentProfile?.schoolId?.villageOrTown || 'Nabha',
        enrolledCourses: enrollments.length,
        completedLessons,
        examsAttempted: attempts.length,
        avgCourseProgress,
        avgExamScore,
        needsSupport: (avgExamScore !== null && avgExamScore < 40) || (enrollments.length > 0 && avgCourseProgress < 30),
      };
    })
  );

  res.status(200).json({
    success: true,
    data: { total: directory.length, students: directory },
  });
});

module.exports = {
  markLessonProgress,
  getStudentAnalytics,
  getTeacherStudentPerformance,
  getAllStudentsDirectory,
};
