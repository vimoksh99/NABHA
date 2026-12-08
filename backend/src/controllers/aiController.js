const AiChatLog = require('../models/AiChatLog');
const asyncHandler = require('../utils/asyncHandler');
const { askLearningAssistant } = require('../services/aiService');

const askAi = asyncHandler(async (req, res) => {
  const { prompt, courseId = null, classLevel = null, mode = 'QA', language = 'EN' } = req.body;

  const resolvedClass =
    classLevel || req.user.studentProfile?.classLevel || null;

  const result = await askLearningAssistant({
    userId: req.user.id,
    userRole: req.user.role,
    prompt,
    courseId,
    classLevel: resolvedClass,
    mode,
    language,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

const getAiHistory = asyncHandler(async (req, res) => {
  const logs = await AiChatLog.find({ userId: req.user.id })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  res.status(200).json({
    success: true,
    data: { logs },
  });
});

module.exports = {
  askAi,
  getAiHistory,
};
