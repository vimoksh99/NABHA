const Course = require('../models/Course');
const User = require('../models/User');
const DoubtThread = require('../models/DoubtThread');
const Announcement = require('../models/Announcement');
const Notification = require('../models/Notification');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { notifyUsers, broadcastEvent } = require('../services/notificationService');

const listTeachers = asyncHandler(async (req, res) => {
  const teachers = await User.find({ role: 'TEACHER', isActive: true })
    .select('fullName email teacherProfile')
    .populate('teacherProfile.schoolId', 'name villageOrTown')
    .sort({ fullName: 1 })
    .lean();

  const mapped = teachers.map((t) => ({
    id: String(t._id),
    fullName: t.fullName,
    email: t.email,
    specialization: t.teacherProfile?.specialization || 'General Educator',
    qualification: t.teacherProfile?.qualification || '',
    schoolName: t.teacherProfile?.schoolId?.name || 'Nabha Vidya',
  }));

  res.status(200).json({ success: true, data: { teachers: mapped } });
});

const listDoubts = asyncHandler(async (req, res) => {
  const { courseId, status, classLevel } = req.query;
  const filter = {};
  if (courseId) filter.courseId = courseId;
  if (status) filter.status = status.toUpperCase();
  if (classLevel) filter.classLevel = Number(classLevel);

  if (req.user.role === 'TEACHER') {
    const myCourses = await Course.find({ teacherId: req.user.id }).select('_id').lean();
    const myCourseIds = myCourses.map((c) => String(c._id));
    filter.$or = [
      { teacherId: req.user.id },
      ...(myCourseIds.length ? [{ courseId: { $in: myCourseIds } }] : []),
    ];
  } else if (req.user.role === 'STUDENT') {
    filter.studentId = req.user.id;
  }

  const doubts = await DoubtThread.find(filter).sort({ updatedAt: -1 }).limit(60).lean();
  res.status(200).json({ success: true, data: { doubts } });
});

const createDoubt = asyncHandler(async (req, res) => {
  const { courseId = null, teacherId = null, materialId = null, title, question, language = 'EN' } = req.body;

  if (!courseId && !teacherId) {
    throw new ApiError(400, 'Please select a Teacher or a Course to raise your question.');
  }

  let resolvedCourse = null;
  if (courseId) {
    resolvedCourse = await Course.findById(courseId).populate('subjectId', 'name');
    if (!resolvedCourse) throw new ApiError(404, 'Selected course not found.');
  }

  const resolvedTeacherId = teacherId || (resolvedCourse ? String(resolvedCourse.teacherId) : null);
  let resolvedTeacher = null;
  if (resolvedTeacherId) {
    resolvedTeacher = await User.findOne({ _id: resolvedTeacherId, role: 'TEACHER' }).select('fullName').lean();
    if (!resolvedTeacher) throw new ApiError(404, 'Selected teacher not found.');
  }

  const classLevel =
    resolvedCourse?.classLevel || req.user.studentProfile?.classLevel || 10;

  const doubt = await DoubtThread.create({
    courseId: resolvedCourse ? String(resolvedCourse._id) : null,
    courseTitle: resolvedCourse?.title || '',
    teacherId: resolvedTeacherId,
    teacherName: resolvedTeacher?.fullName || '',
    materialId,
    studentId: req.user.id,
    studentName: req.user.fullName,
    classLevel,
    subjectName: resolvedCourse?.subjectId?.name || 'Direct Question',
    title,
    question,
    language,
  });

  if (resolvedCourse) {
    broadcastEvent(`course:${resolvedCourse._id}`, 'doubt:created', doubt);
  }
  if (resolvedTeacherId) {
    broadcastEvent(`user:${resolvedTeacherId}`, 'doubt:created', doubt);
    await notifyUsers({
      userIds: [resolvedTeacherId],
      title: `New Question from ${req.user.fullName} (Class ${classLevel})`,
      message: title,
      type: 'DOUBT',
      metadata: { doubtId: String(doubt._id), courseId: doubt.courseId },
    });
  }

  res.status(201).json({
    success: true,
    message: resolvedTeacher
      ? `Question sent directly to ${resolvedTeacher.fullName}!`
      : 'Question posted successfully.',
    data: { doubt },
  });
});

const replyToDoubt = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { message, status } = req.body;

  const doubt = await DoubtThread.findById(id);
  if (!doubt) throw new ApiError(404, 'Doubt thread not found.');

  doubt.replies.push({
    senderId: req.user.id,
    senderName: req.user.fullName,
    senderRole: req.user.role,
    message,
  });

  if (status && ['OPEN', 'ANSWERED', 'RESOLVED'].includes(status)) {
    doubt.status = status;
  } else if (req.user.role === 'TEACHER' || req.user.role === 'ADMIN') {
    doubt.status = 'ANSWERED';
  }

  await doubt.save();

  if (doubt.courseId) {
    broadcastEvent(`course:${doubt.courseId}`, 'doubt:replied', {
      doubtId: doubt._id,
      doubt,
    });
  }

  if (doubt.studentId !== req.user.id) {
    broadcastEvent(`user:${doubt.studentId}`, 'doubt:replied', {
      doubtId: doubt._id,
      doubt,
    });
    await notifyUsers({
      userIds: [doubt.studentId],
      title: `Reply from ${req.user.fullName}: ${doubt.title}`,
      message: message.slice(0, 120),
      type: 'DOUBT',
      metadata: { doubtId: String(doubt._id), courseId: doubt.courseId },
    });
  } else if (doubt.teacherId && doubt.teacherId !== req.user.id) {
    await notifyUsers({
      userIds: [doubt.teacherId],
      title: `Follow-up from ${req.user.fullName}: ${doubt.title}`,
      message: message.slice(0, 120),
      type: 'DOUBT',
      metadata: { doubtId: String(doubt._id) },
    });
  }

  res.status(200).json({
    success: true,
    message: 'Reply added.',
    data: { doubt },
  });
});

const listAnnouncements = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'STUDENT') {
    filter.targetRole = { $in: ['ALL', 'STUDENT'] };
    if (req.user.studentProfile?.classLevel) {
      filter.$or = [
        { classLevel: null },
        { classLevel: req.user.studentProfile.classLevel },
      ];
    }
  } else if (req.user.role === 'TEACHER') {
    filter.targetRole = { $in: ['ALL', 'TEACHER'] };
  }

  const announcements = await Announcement.find(filter)
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();

  res.status(200).json({ success: true, data: { announcements } });
});

const createAnnouncement = asyncHandler(async (req, res) => {
  const {
    title,
    message,
    targetRole = 'ALL',
    classLevel = null,
    courseId = null,
    priority = 'NORMAL',
    language = 'EN',
  } = req.body;

  const announcement = await Announcement.create({
    title,
    message,
    targetRole: targetRole.toUpperCase(),
    classLevel: classLevel ? Number(classLevel) : null,
    courseId,
    authorId: req.user.id,
    authorName: req.user.fullName,
    authorRole: req.user.role,
    priority: priority.toUpperCase(),
    language,
  });

  const userFilter = { isActive: true };
  if (targetRole === 'STUDENT') userFilter.role = 'STUDENT';
  if (targetRole === 'TEACHER') userFilter.role = 'TEACHER';

  const recipients = await User.find(userFilter).select('_id studentProfile').lean();
  const targetUserIds = recipients
    .filter((u) => {
      if (!classLevel || !u.studentProfile?.classLevel) return true;
      return u.studentProfile.classLevel === Number(classLevel);
    })
    .map((u) => String(u._id))
    .filter((id) => id !== req.user.id);

  await notifyUsers({
    userIds: targetUserIds,
    title: `Announcement: ${title}`,
    message,
    type: 'ANNOUNCEMENT',
    metadata: { announcementId: String(announcement._id), priority },
  });

  broadcastEvent('global', 'announcement:new', announcement);

  res.status(201).json({
    success: true,
    message: 'Announcement published.',
    data: { announcement },
  });
});

const listNotifications = asyncHandler(async (req, res) => {
  const notifications = await Notification.find({ userId: req.user.id })
    .sort({ createdAt: -1 })
    .limit(40)
    .lean();

  const unreadCount = await Notification.countDocuments({
    userId: req.user.id,
    isRead: false,
  });

  res.status(200).json({
    success: true,
    data: { notifications, unreadCount },
  });
});

const markNotificationRead = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (id === 'all') {
    await Notification.updateMany({ userId: req.user.id, isRead: false }, { $set: { isRead: true } });
  } else {
    await Notification.findOneAndUpdate(
      { _id: id, userId: req.user.id },
      { $set: { isRead: true } }
    );
  }
  res.status(200).json({ success: true, message: 'Notifications updated.' });
});

module.exports = {
  listTeachers,
  listDoubts,
  createDoubt,
  replyToDoubt,
  listAnnouncements,
  createAnnouncement,
  listNotifications,
  markNotificationRead,
};
