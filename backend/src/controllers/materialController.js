const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const LearningMaterial = require('../models/LearningMaterial');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, formatPaginatedResponse } = require('../utils/pagination');
const { generateEmbedding } = require('../services/aiService');
const { notifyUsers } = require('../services/notificationService');

const listMaterials = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { courseId, classLevel, subjectName, materialType, language, search } = req.query;

  const filter = {};
  if (courseId) filter.courseId = courseId;
  if (classLevel) filter.classLevel = Number(classLevel);
  if (subjectName) filter.subjectName = new RegExp(subjectName, 'i');
  if (materialType) filter.materialType = materialType.toUpperCase();
  if (language) filter.language = language.toUpperCase();
  if (req.user.role === 'STUDENT') filter.isPublished = true;

  if (search) {
    const regex = new RegExp(search, 'i');
    filter.$or = [
      { title: regex },
      { chapterTitle: regex },
      { description: regex },
      { subjectName: regex },
      { tags: regex },
    ];
  }

  const [items, total] = await Promise.all([
    LearningMaterial.find(filter)
      .sort({ classLevel: 1, chapterNumber: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    LearningMaterial.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: formatPaginatedResponse(items, total, page, limit),
  });
});

const createMaterial = asyncHandler(async (req, res) => {
  const {
    courseId,
    chapterNumber = 1,
    chapterTitle,
    title,
    description = '',
    materialType,
    language = 'EN',
    externalUrl = '',
    textContent = '',
    tags = [],
  } = req.body;

  const course = await Course.findById(courseId).populate('subjectId', 'name');
  if (!course) throw new ApiError(404, 'Course not found.');

  if (req.user.role === 'TEACHER' && String(course.teacherId) !== req.user.id) {
    throw new ApiError(403, 'You can only upload materials to your assigned courses.');
  }

  const fileUrl = req.file ? `/uploads/${req.file.filename}` : '';
  const parsedTags = Array.isArray(tags)
    ? tags
    : String(tags || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

  const combinedText = `${title}\n${chapterTitle}\n${description}\n${textContent}`.trim();
  const embedding = await generateEmbedding(combinedText);

  const material = await LearningMaterial.create({
    courseId: String(course._id),
    teacherId: String(course.teacherId),
    classLevel: course.classLevel,
    subjectName: course.subjectId?.name || 'Subject',
    chapterNumber: Number(chapterNumber),
    chapterTitle,
    title,
    description,
    materialType: materialType.toUpperCase(),
    language: language.toUpperCase(),
    fileUrl,
    externalUrl,
    textContent,
    tags: parsedTags,
    embedding,
  });

  const enrollments = await Enrollment.find({ courseId: course._id }).select('studentId').lean();
  await notifyUsers({
    userIds: enrollments.map((e) => String(e.studentId)),
    title: `New ${materialType} Added in ${course.title}`,
    message: `Chapter ${chapterNumber}: ${title} (${language})`,
    type: 'MATERIAL',
    metadata: { courseId: String(course._id), materialId: String(material._id) },
  });

  res.status(201).json({
    success: true,
    message: 'Learning material uploaded successfully.',
    data: { material },
  });
});

const trackMaterialAction = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { action = 'view' } = req.body;

  const incField = action === 'download' ? { downloadCount: 1 } : { viewCount: 1 };
  const material = await LearningMaterial.findByIdAndUpdate(
    id,
    { $inc: incField },
    { new: true }
  );

  if (!material) throw new ApiError(404, 'Material not found.');

  res.status(200).json({
    success: true,
    data: { material },
  });
});

const deleteMaterial = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const material = await LearningMaterial.findById(id);
  if (!material) throw new ApiError(404, 'Learning material not found.');

  if (req.user.role === 'TEACHER' && material.teacherId !== req.user.id) {
    throw new ApiError(403, 'You can only delete your own learning materials.');
  }

  await LearningMaterial.findByIdAndDelete(id);
  res.status(200).json({ success: true, message: 'Material deleted.' });
});

module.exports = {
  listMaterials,
  createMaterial,
  trackMaterialAction,
  deleteMaterial,
};
