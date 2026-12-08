const Assignment = require('../models/Assignment');
const AssignmentSubmission = require('../models/AssignmentSubmission');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, formatPaginatedResponse } = require('../utils/pagination');
const { notifyUsers } = require('../services/notificationService');

const listAssignments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { courseId } = req.query;

  const filter = {};
  if (courseId) filter.courseId = courseId;

  if (req.user.role === 'TEACHER') {
    filter.teacherId = req.user.id;
  } else if (req.user.role === 'STUDENT') {
    filter.isPublished = true;
    const classCourses = await Course.find({
      classLevel: req.user.studentProfile?.classLevel || 10,
    })
      .select('_id')
      .lean();
    const enrolled = await Enrollment.find({ studentId: req.user.id }).select('courseId').lean();
    const courseIds = [
      ...new Set([
        ...classCourses.map((c) => String(c._id)),
        ...enrolled.map((e) => String(e.courseId)),
      ]),
    ];
    if (!courseId) {
      filter.courseId = { $in: courseIds };
    }
  }

  const [assignments, total] = await Promise.all([
    Assignment.find(filter)
      .populate('courseId', 'title classLevel')
      .populate('teacherId', 'fullName')
      .sort({ dueDate: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Assignment.countDocuments(filter),
  ]);

  const enriched = await Promise.all(
    assignments.map(async (a) => {
      const base = {
        ...a,
        id: String(a._id),
        course: a.courseId,
        teacher: { user: a.teacherId },
      };
      if (req.user.role === 'STUDENT') {
        const sub = await AssignmentSubmission.findOne({
          assignmentId: a._id,
          studentId: req.user.id,
        }).lean();
        base.submissions = sub ? [sub] : [];
      } else {
        const subCount = await AssignmentSubmission.countDocuments({ assignmentId: a._id });
        base._count = { submissions: subCount };
      }
      return base;
    })
  );

  res.status(200).json({
    success: true,
    data: formatPaginatedResponse(enriched, total, page, limit),
  });
});

const createAssignment = asyncHandler(async (req, res) => {
  const { courseId, title, description, chapterNumber = 1, maxMarks = 100, dueDate, language = 'EN' } = req.body;
  const course = await Course.findById(courseId);
  if (!course) throw new ApiError(404, 'Course not found.');

  if (req.user.role === 'TEACHER' && String(course.teacherId) !== req.user.id) {
    throw new ApiError(403, 'You can only create assignments for your own courses.');
  }

  const attachmentUrl = req.file ? `/uploads/${req.file.filename}` : '';

  const assignment = await Assignment.create({
    courseId,
    teacherId: course.teacherId,
    title,
    description,
    chapterNumber: Number(chapterNumber),
    maxMarks: Number(maxMarks),
    dueDate: new Date(dueDate),
    attachmentUrl,
    language,
  });

  const enrollments = await Enrollment.find({ courseId }).select('studentId').lean();
  await notifyUsers({
    userIds: enrollments.map((e) => String(e.studentId)),
    title: `New Assignment: ${title}`,
    message: `Due on ${new Date(dueDate).toLocaleDateString()} • Max Marks: ${maxMarks}`,
    type: 'ASSIGNMENT',
    metadata: { assignmentId: String(assignment._id), courseId },
  });

  res.status(201).json({
    success: true,
    message: 'Assignment created successfully.',
    data: { assignment },
  });
});

const submitAssignment = asyncHandler(async (req, res) => {
  const { id: assignmentId } = req.params;
  const { submissionText } = req.body;

  if (req.user.role !== 'STUDENT') {
    throw new ApiError(403, 'Only students can submit assignments.');
  }

  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) throw new ApiError(404, 'Assignment not found.');

  const fileUrl = req.file ? `/uploads/${req.file.filename}` : '';
  if (!submissionText && !fileUrl) {
    throw new ApiError(400, 'Please provide solution text or upload a file.');
  }

  const isLate = new Date() > assignment.dueDate;

  const submission = await AssignmentSubmission.findOneAndUpdate(
    { assignmentId, studentId: req.user.id },
    {
      $set: {
        submissionText: submissionText || '',
        ...(fileUrl ? { fileUrl } : {}),
        submittedAt: new Date(),
        status: isLate ? 'LATE' : 'SUBMITTED',
      },
    },
    { upsert: true, new: true }
  );

  await notifyUsers({
    userIds: [String(assignment.teacherId)],
    title: 'Assignment Submission Received',
    message: `${req.user.fullName} submitted "${assignment.title}".`,
    type: 'ASSIGNMENT',
    metadata: { assignmentId, submissionId: String(submission._id) },
  });

  res.status(201).json({
    success: true,
    message: 'Assignment submitted successfully.',
    data: { submission },
  });
});

const listAssignmentSubmissions = asyncHandler(async (req, res) => {
  const { id: assignmentId } = req.params;
  const submissions = await AssignmentSubmission.find({ assignmentId })
    .populate('studentId', 'fullName email studentProfile')
    .sort({ submittedAt: -1 })
    .lean();

  const mapped = submissions.map((s) => ({
    ...s,
    id: String(s._id),
    student: { user: s.studentId },
  }));

  res.status(200).json({
    success: true,
    data: { submissions: mapped },
  });
});

const gradeSubmission = asyncHandler(async (req, res) => {
  const { submissionId } = req.params;
  const { marksObtained, feedback } = req.body;

  const existing = await AssignmentSubmission.findById(submissionId).populate('assignmentId');
  if (!existing) throw new ApiError(404, 'Submission not found.');

  const maxMarks = existing.assignmentId?.maxMarks || 100;
  if (Number(marksObtained) < 0 || Number(marksObtained) > maxMarks) {
    throw new ApiError(400, `Marks must be between 0 and ${maxMarks}.`);
  }

  existing.marksObtained = Number(marksObtained);
  existing.feedback = feedback || '';
  existing.gradedBy = req.user.id;
  existing.gradedAt = new Date();
  existing.status = 'GRADED';
  await existing.save();

  await notifyUsers({
    userIds: [String(existing.studentId)],
    title: `Assignment Graded: ${existing.assignmentId?.title}`,
    message: `You scored ${marksObtained}/${maxMarks}.`,
    type: 'GRADE',
    metadata: { assignmentId: String(existing.assignmentId?._id), submissionId: String(existing._id) },
  });

  res.status(200).json({
    success: true,
    message: 'Submission graded successfully.',
    data: { submission: existing },
  });
});

module.exports = {
  listAssignments,
  createAssignment,
  submitAssignment,
  listAssignmentSubmissions,
  gradeSubmission,
};
