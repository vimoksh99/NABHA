const env = require('../config/env');
const LearningMaterial = require('../models/LearningMaterial');
const AiChatLog = require('../models/AiChatLog');

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function hasValidGoogleKey() {
  return Boolean(
    env.googleApiKey &&
      !env.googleApiKey.startsWith('your_google') &&
      env.googleApiKey.trim().length > 10
  );
}

async function generateEmbedding(text) {
  if (!hasValidGoogleKey() || !text || !text.trim()) return [];
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.geminiEmbeddingModel}:embedContent?key=${encodeURIComponent(env.googleApiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: { parts: [{ text: text.slice(0, 6000) }] },
      }),
    });
    if (!response.ok) return [];
    const data = await response.json();
    return data?.embedding?.values || [];
  } catch (err) {
    console.warn('[AI] Gemini embedding skipped:', err.message);
    return [];
  }
}

async function retrieveRelevantMaterials({ query, courseId, classLevel, limit = 3 }) {
  const filter = { isPublished: true };
  if (courseId) filter.courseId = courseId;
  if (classLevel) filter.classLevel = Number(classLevel);

  if (hasValidGoogleKey()) {
    const queryEmbedding = await generateEmbedding(query);
    if (queryEmbedding.length > 0) {
      const candidates = await LearningMaterial.find(filter)
        .select('+embedding title chapterTitle subjectName classLevel language textContent description')
        .limit(30)
        .lean();

      const scored = candidates
        .map((mat) => ({
          ...mat,
          score: cosineSimilarity(queryEmbedding, mat.embedding),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

      if (scored.length > 0 && scored[0].score > 0.2) {
        return scored;
      }
    }
  }

  const regex = new RegExp(query.split(/\s+/).filter(Boolean).slice(0, 4).join('|') || '.', 'i');
  return LearningMaterial.find({
    ...filter,
    $or: [{ title: regex }, { chapterTitle: regex }, { description: regex }, { textContent: regex }],
  })
    .select('title chapterTitle subjectName classLevel language textContent description')
    .limit(limit)
    .lean();
}

function buildSystemPrompt({ mode, language, classLevel, contextText }) {
  const langMap = {
    EN: 'English',
    PA: 'Punjabi (Gurmukhi script with clear simple terms)',
    HI: 'Hindi (Devanagari script with clear simple terms)',
  };

  const modeInstructions = {
    EXPLAIN: 'Explain the concept step-by-step using relatable everyday rural Punjab examples (like farming, irrigation, solar panels, local markets).',
    SIMPLIFY: 'Break down the difficult topic into very simple bullet points suitable for a school student.',
    PRACTICE: 'Generate 3 to 5 practice questions (mix of MCQs and short answers) with answers and brief explanations at the end.',
    QA: 'Answer the student question clearly, accurately, and encouragingly.',
  };

  return [
    'You are "Nabha Vidya AI Guru", a supportive tutor for Classes 6-12 rural school students in Nabha, Punjab.',
    `Target Class Level: ${classLevel ? `Class ${classLevel}` : 'Classes 6-12'}.`,
    `Respond in: ${langMap[language] || 'English'}.`,
    `Task Style: ${modeInstructions[mode] || modeInstructions.QA}`,
    contextText
      ? `Use the following verified Nabha Vidya course materials when relevant:\n${contextText}`
      : 'Use clear NCERT/PSEB-aligned school curriculum knowledge.',
  ].join('\n\n');
}

async function askLearningAssistant({
  userId,
  userRole,
  prompt,
  courseId = null,
  classLevel = null,
  mode = 'QA',
  language = 'EN',
}) {
  const materials = await retrieveRelevantMaterials({ query: prompt, courseId, classLevel });
  const contextText = materials
    .map(
      (m, idx) =>
        `[Material ${idx + 1}: ${m.title} (${m.subjectName}, Class ${m.classLevel})]\n${m.description || ''}\n${(m.textContent || '').slice(0, 800)}`
    )
    .join('\n---\n');

  let answer = '';

  if (hasValidGoogleKey()) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.geminiModel}:generateContent?key=${encodeURIComponent(env.googleApiKey)}`;
    const systemPrompt = buildSystemPrompt({ mode, language, classLevel, contextText });

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.5, maxOutputTokens: 800 },
      }),
    });

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error(`Google Gemini API error (${response.status}): ${errBody.slice(0, 200)}`);
    }

    const data = await response.json();
    answer =
      data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
      'Unable to generate a response right now.';
  } else {
    const matNote = materials.length
      ? `\n\nMatched Course Notes:\n${materials
          .map((m) => `• ${m.title}: ${(m.textContent || m.description || '').slice(0, 220)}`)
          .join('\n')}`
      : '';
    answer =
      `[Google Gemini Preview — Set GOOGLE_API_KEY in backend/.env for live AI responses]\n\n` +
      `Topic Query (${mode}, ${language}): "${prompt}"\n` +
      `Study Tip: Break the chapter into definitions, formulas, and 2 solved examples.${matNote}`;
  }

  const referencedIds = materials.map((m) => String(m._id));
  await AiChatLog.create({
    userId: String(userId),
    userRole,
    courseId: courseId ? String(courseId) : null,
    mode,
    language,
    prompt,
    response: answer,
    referencedMaterialIds: referencedIds,
  });

  return {
    answer,
    mode,
    language,
    referencedMaterials: materials.map((m) => ({
      id: m._id,
      title: m.title,
      subjectName: m.subjectName,
      chapterTitle: m.chapterTitle,
    })),
  };
}

module.exports = {
  cosineSimilarity,
  generateEmbedding,
  retrieveRelevantMaterials,
  askLearningAssistant,
};
