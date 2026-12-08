const Examination = require('../models/Examination');
const ExamAttempt = require('../models/ExamAttempt');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const QuestionBank = require('../models/QuestionBank');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, formatPaginatedResponse } = require('../utils/pagination');
const { evaluateExamAnswers } = require('../services/examEvaluationService');
const { notifyUsers } = require('../services/notificationService');

const listExams = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { courseId, classLevel } = req.query;

  const filter = {};
  if (courseId) filter.courseId = courseId;
  if (classLevel) filter.classLevel = Number(classLevel);

  if (req.user.role === 'TEACHER') {
    filter.teacherId = req.user.id;
  } else if (req.user.role === 'STUDENT') {
    filter.isPublished = true;
    filter.classLevel = req.user.studentProfile?.classLevel || 10;
  }

  const [exams, total] = await Promise.all([
    Examination.find(filter)
      .populate('courseId', 'title code')
      .populate('teacherId', 'fullName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Examination.countDocuments(filter),
  ]);

  const enriched = await Promise.all(
    exams.map(async (ex) => {
      const base = {
        ...ex,
        id: String(ex._id),
        course: ex.courseId,
        teacher: { user: ex.teacherId },
      };
      if (req.user.role === 'STUDENT') {
        base.attempts = await ExamAttempt.find({
          examId: ex._id,
          studentId: req.user.id,
        })
          .sort({ createdAt: -1 })
          .lean();
      } else {
        const count = await ExamAttempt.countDocuments({ examId: ex._id });
        base._count = { attempts: count };
      }
      return base;
    })
  );

  res.status(200).json({
    success: true,
    data: formatPaginatedResponse(enriched, total, page, limit),
  });
});

const createExam = asyncHandler(async (req, res) => {
  const {
    courseId,
    title,
    description = '',
    durationMinutes = 30,
    passingMarks = 35,
    scheduledStart,
    scheduledEnd,
    language = 'EN',
    questions = [],
  } = req.body;

  if (!Array.isArray(questions) || questions.length === 0) {
    throw new ApiError(400, 'At least one question is required to create an examination.');
  }

  const course = await Course.findById(courseId).populate('subjectId', 'name');
  if (!course) throw new ApiError(404, 'Course not found.');

  if (req.user.role === 'TEACHER' && String(course.teacherId) !== req.user.id) {
    throw new ApiError(403, 'You can only create exams for your assigned courses.');
  }

  const totalMarks = questions.reduce((sum, q) => sum + Number(q.marks || 1), 0);

  const exam = await Examination.create({
    courseId,
    teacherId: course.teacherId,
    title,
    description,
    classLevel: course.classLevel,
    durationMinutes: Number(durationMinutes),
    totalMarks,
    passingMarks: Number(passingMarks),
    scheduledStart: scheduledStart ? new Date(scheduledStart) : null,
    scheduledEnd: scheduledEnd ? new Date(scheduledEnd) : null,
    isPublished: true,
    autoEvaluate: true,
  });

  const qb = await QuestionBank.create({
    courseId: String(course._id),
    teacherId: String(course.teacherId),
    examId: String(exam._id),
    title: `${title} Question Bank`,
    classLevel: course.classLevel,
    subjectName: course.subjectId?.name || 'Subject',
    language,
    questions: questions.map((q) => ({
      questionText: q.questionText,
      questionType: q.questionType || 'MCQ',
      options: q.options || [],
      correctAnswer: q.correctAnswer,
      marks: Number(q.marks || 1),
      explanation: q.explanation || '',
      difficulty: q.difficulty || 'MEDIUM',
    })),
  });

  exam.questionBankId = qb._id;
  await exam.save();

  const enrollments = await Enrollment.find({ courseId }).select('studentId').lean();
  await notifyUsers({
    userIds: enrollments.map((e) => String(e.studentId)),
    title: `New Examination: ${title}`,
    message: `Duration: ${durationMinutes} mins • Total Marks: ${totalMarks}`,
    type: 'EXAM',
    metadata: { examId: String(exam._id), courseId },
  });

  res.status(201).json({
    success: true,
    message: 'Examination and question bank created successfully.',
    data: { exam: { ...exam.toObject(), id: String(exam._id) }, questionBank: qb },
  });
});

const startExamAttempt = asyncHandler(async (req, res) => {
  const { id: examId } = req.params;
  if (req.user.role !== 'STUDENT') {
    throw new ApiError(403, 'Only students can attempt examinations.');
  }

  const exam = await Examination.findById(examId).populate('courseId', 'title').lean();
  if (!exam || !exam.isPublished) {
    throw new ApiError(404, 'Examination not found or not published.');
  }

  const qb = exam.questionBankId ? await QuestionBank.findById(exam.questionBankId).lean() : null;
  if (!qb || !qb.questions?.length) {
    throw new ApiError(404, 'Questions for this examination are not configured.');
  }

  let attempt = await ExamAttempt.findOne({
    examId,
    studentId: req.user.id,
    status: 'IN_PROGRESS',
  });

  if (attempt) {
    const expiryMs = attempt.startedAt.getTime() + exam.durationMinutes * 60 * 1000;
    if (Date.now() >= expiryMs) {
      attempt.status = 'TIMED_OUT';
      attempt.submittedAt = new Date();
      await attempt.save();
      attempt = null;
    }
  }

  if (!attempt) {
    attempt = await ExamAttempt.create({
      examId,
      studentId: req.user.id,
      status: 'IN_PROGRESS',
    });
  }

  const sanitizedQuestions = qb.questions.map((q) => ({
    _id: q._id,
    questionText: q.questionText,
    questionType: q.questionType,
    options: q.options,
    marks: q.marks,
    difficulty: q.difficulty,
  }));

  res.status(200).json({
    success: true,
    data: {
      exam: { ...exam, id: String(exam._id), course: exam.courseId },
      attempt: { ...attempt.toObject(), id: String(attempt._id) },
      questions: sanitizedQuestions,
      expiresAt: new Date(attempt.startedAt.getTime() + exam.durationMinutes * 60 * 1000),
    },
  });
});

const submitExamAttempt = asyncHandler(async (req, res) => {
  const { attemptId } = req.params;
  const { answers = {} } = req.body;

  if (req.user.role !== 'STUDENT') {
    throw new ApiError(403, 'Only students can submit examination attempts.');
  }

  const attempt = await ExamAttempt.findById(attemptId).populate('examId');
  if (!attempt) throw new ApiError(404, 'Exam attempt not found.');
  if (String(attempt.studentId) !== req.user.id) {
    throw new ApiError(403, 'You cannot submit another student’s attempt.');
  }
  if (attempt.status !== 'IN_PROGRESS') {
    throw new ApiError(400, 'This exam attempt has already been submitted.');
  }

  const exam = attempt.examId;
  const qb = exam.questionBankId ? await QuestionBank.findById(exam.questionBankId).lean() : null;
  if (!qb) throw new ApiError(404, 'Question bank missing for this exam.');

  const elapsedMs = Date.now() - attempt.startedAt.getTime();
  const allowedMs = (exam.durationMinutes + 1) * 60 * 1000;
  const timedOut = elapsedMs > allowedMs;

  const evaluation = evaluateExamAnswers(qb.questions, answers, exam.passingMarks);

  attempt.submittedAt = new Date();
  attempt.status = timedOut ? 'TIMED_OUT' : evaluation.requiresManualReview ? 'SUBMITTED' : 'EVALUATED';
  attempt.objectiveMarks = evaluation.objectiveMarks;
  attempt.subjectiveMarks = evaluation.subjectiveMarks;
  attempt.totalMarksObtained = evaluation.totalMarksObtained;
  attempt.percentage = evaluation.percentage;
  attempt.isPassed = evaluation.isPassed;
  attempt.answersJson = answers;
  attempt.evaluationSummary = evaluation.breakdown;
  await attempt.save();

  res.status(200).json({
    success: true,
    message: 'Examination submitted and evaluated.',
    data: { attempt, evaluation },
  });
});

const getExamReports = asyncHandler(async (req, res) => {
  const { id: examId } = req.params;
  const exam = await Examination.findById(examId).populate('courseId', 'title').lean();
  if (!exam) throw new ApiError(404, 'Examination not found.');

  const attempts = await ExamAttempt.find({ examId })
    .populate('studentId', 'fullName email')
    .sort({ submittedAt: -1 })
    .lean();

  const mappedAttempts = attempts.map((a) => ({
    ...a,
    id: String(a._id),
    student: { user: a.studentId },
  }));

  res.status(200).json({
    success: true,
    data: { exam: { ...exam, id: String(exam._id), course: exam.courseId }, attempts: mappedAttempts },
  });
});

const listMyResults = asyncHandler(async (req, res) => {
  if (req.user.role !== 'STUDENT') {
    throw new ApiError(403, 'Only students have personal exam results.');
  }

  const attempts = await ExamAttempt.find({
    studentId: req.user.id,
    status: { $ne: 'IN_PROGRESS' },
  })
    .populate({
      path: 'examId',
      populate: { path: 'courseId', populate: { path: 'subjectId', select: 'name' } },
    })
    .sort({ submittedAt: -1 })
    .lean();

  const mapped = attempts.map((a) => ({
    ...a,
    id: String(a._id),
    exam: {
      ...a.examId,
      course: a.examId?.courseId
        ? { ...a.examId.courseId, subject: a.examId.courseId.subjectId }
        : null,
    },
  }));

  res.status(200).json({
    success: true,
    data: { attempts: mapped },
  });
});

const deleteExam = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const exam = await Examination.findById(id);
  if (!exam) throw new ApiError(404, 'Examination not found.');

  if (req.user.role === 'TEACHER' && String(exam.teacherId) !== req.user.id) {
    throw new ApiError(403, 'You can only delete your own examinations.');
  }

  await Examination.findByIdAndDelete(id);
  if (exam.questionBankId) {
    await QuestionBank.findByIdAndDelete(exam.questionBankId);
  }

  res.status(200).json({ success: true, message: 'Examination deleted.' });
});

const gradeExamAttempt = asyncHandler(async (req, res) => {
  const { attemptId } = req.params;
  const { totalMarksObtained, subjectiveMarks, teacherRemarks = '' } = req.body;

  const attempt = await ExamAttempt.findById(attemptId).populate('examId');
  if (!attempt) throw new ApiError(404, 'Exam attempt not found.');

  const exam = attempt.examId;
  if (!exam) throw new ApiError(404, 'Examination not found.');

  if (req.user.role === 'TEACHER' && String(exam.teacherId) !== req.user.id) {
    throw new ApiError(403, 'You can only upload marks for your own examinations.');
  }

  let nextTotal = attempt.totalMarksObtained;
  if (totalMarksObtained !== undefined && totalMarksObtained !== '') {
    nextTotal = Number(totalMarksObtained);
  } else if (subjectiveMarks !== undefined && subjectiveMarks !== '') {
    attempt.subjectiveMarks = Number(subjectiveMarks);
    nextTotal = attempt.objectiveMarks + attempt.subjectiveMarks;
  }

  if (Number.isNaN(nextTotal) || nextTotal < 0 || nextTotal > exam.totalMarks) {
    throw new ApiError(400, `Marks must be between 0 and ${exam.totalMarks}.`);
  }

  attempt.totalMarksObtained = nextTotal;
  attempt.percentage =
    exam.totalMarks > 0
      ? Math.round((nextTotal / exam.totalMarks) * 10000) / 100
      : 0;
  attempt.isPassed = nextTotal >= exam.passingMarks;
  attempt.teacherRemarks = teacherRemarks;
  attempt.gradedBy = req.user.id;
  attempt.gradedAt = new Date();
  attempt.status = 'EVALUATED';
  await attempt.save();

  await notifyUsers({
    userIds: [String(attempt.studentId)],
    title: `Exam Marks Updated: ${exam.title}`,
    message: `Your teacher uploaded marks: ${nextTotal}/${exam.totalMarks} (${attempt.percentage}%).`,
    type: 'GRADE',
    metadata: { examId: String(exam._id), attemptId: String(attempt._id) },
  });

  res.status(200).json({
    success: true,
    message: 'Student exam marks uploaded and student notified.',
    data: { attempt },
  });
});

const pushExamToStudents = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const exam = await Examination.findById(id);
  if (!exam) throw new ApiError(404, 'Examination not found.');

  if (req.user.role === 'TEACHER' && String(exam.teacherId) !== req.user.id) {
    throw new ApiError(403, 'You can only push your own examinations.');
  }

  exam.isPublished = true;
  await exam.save();

  const User = require('../models/User');
  const classStudents = await User.find({
    role: 'STUDENT',
    isActive: true,
    'studentProfile.classLevel': exam.classLevel,
  })
    .select('_id')
    .lean();

  const enrollments = await Enrollment.find({ courseId: exam.courseId })
    .select('studentId')
    .lean();

  const recipientIds = [
    ...new Set([
      ...classStudents.map((s) => String(s._id)),
      ...enrollments.map((e) => String(e.studentId)),
    ]),
  ];

  await notifyUsers({
    userIds: recipientIds,
    title: `Exam Pushed: ${exam.title}`,
    message: `Class ${exam.classLevel} Quiz/Exam is live now • ${exam.durationMinutes} mins • ${exam.totalMarks} Marks`,
    type: 'EXAM',
    metadata: { examId: String(exam._id), courseId: String(exam.courseId) },
  });

  res.status(200).json({
    success: true,
    message: `Exam pushed to ${recipientIds.length} student(s).`,
    data: { exam, notifiedCount: recipientIds.length },
  });
});

module.exports = {
  listExams,
  createExam,
  startExamAttempt,
  submitExamAttempt,
  getExamReports,
  listMyResults,
  deleteExam,
  gradeExamAttempt,
  pushExamToStudents,
};
