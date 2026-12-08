const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_key_for_nabha_vidya';

const app = require('../src/app');
const env = require('../src/config/env');
const User = require('../src/models/User');
const { evaluateExamAnswers } = require('../src/services/examEvaluationService');
const { generateSixDigitOtp, dispatchOtpViaGoogle } = require('../src/services/otpService');
const { cosineSimilarity } = require('../src/services/aiService');

test('GET /api/v1/health returns healthy status', async () => {
  const res = await request(app).get('/api/v1/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.status, 'healthy');
});

test('GET / returns API service info', async () => {
  const res = await request(app).get('/');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.match(res.body.name, /Nabha Vidya/);
});

test('Unknown API route returns 404 structured JSON error', async () => {
  const res = await request(app).get('/api/v1/non-existent-endpoint');
  assert.equal(res.status, 404);
  assert.equal(res.body.success, false);
});

test('Auth validation rejects invalid email and short password', async () => {
  const res = await request(app)
    .post('/api/v1/auth/register/STUDENT')
    .send({ email: 'not-an-email', password: '123', fullName: 'Test' });
  assert.equal(res.status, 400);
  assert.equal(res.body.success, false);
});

test('Auth OTP validation rejects non-6-digit OTP', async () => {
  const res = await request(app)
    .post('/api/v1/auth/verify-otp/STUDENT')
    .send({ email: 'student@nabhavidya.org', otp: '12AB' });
  assert.equal(res.status, 400);
  assert.equal(res.body.success, false);
});

test('Auth password reset validation rejects short newPassword and invalid OTP', async () => {
  const res = await request(app)
    .post('/api/v1/auth/reset-password/STUDENT')
    .send({ email: 'student@nabhavidya.org', otp: '123456', newPassword: '123' });
  assert.equal(res.status, 400);
  assert.equal(res.body.success, false);
});

test('Protected routes reject unauthenticated requests with 401', async () => {
  const res = await request(app).get('/api/v1/courses');
  assert.equal(res.status, 401);
  assert.equal(res.body.success, false);
});

test('RBAC blocks STUDENT from accessing /api/v1/admin/analytics with 403', async () => {
  const originalFindById = User.findById;
  User.findById = () => ({
    select: () => ({
      populate: () => ({
        populate: () => ({
          lean: async () => ({
            _id: 'student-user-1',
            email: 'student@nabhavidya.org',
            role: 'STUDENT',
            fullName: 'Arshdeep Singh',
            isActive: true,
            studentProfile: { classLevel: 10 },
          }),
        }),
      }),
    }),
  });

  try {
    const token = jwt.sign(
      { userId: 'student-user-1', role: 'STUDENT', email: 'student@nabhavidya.org' },
      process.env.JWT_SECRET
    );
    const res = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);

    const studentsRes = await request(app)
      .get('/api/v1/progress/students/all')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(studentsRes.status, 403);
    assert.equal(studentsRes.body.success, false);
  } finally {
    User.findById = originalFindById;
  }
});

test('Exam auto-evaluation scores MCQ, True/False, and Short Answer accurately', () => {
  const questions = [
    { _id: 'q1', questionText: '2+2?', questionType: 'MCQ', correctAnswer: '4', marks: 5 },
    { _id: 'q2', questionText: 'Sun rises in East?', questionType: 'TRUE_FALSE', correctAnswer: 'True', marks: 5 },
    { _id: 'q3', questionText: 'Unit of Resistance?', questionType: 'SHORT_ANSWER', correctAnswer: 'Ohm', marks: 5 },
  ];

  const result = evaluateExamAnswers(
    questions,
    { q1: '4', q2: ' false ', q3: 'ohm' },
    8
  );

  assert.equal(result.objectiveMarks, 5);
  assert.equal(result.subjectiveMarks, 5);
  assert.equal(result.totalMarksObtained, 10);
  assert.equal(result.maxPossibleMarks, 15);
  assert.equal(result.isPassed, true);
  assert.equal(result.requiresManualReview, false);
});

test('generateSixDigitOtp always produces a 6-digit numeric string', () => {
  for (let i = 0; i < 25; i += 1) {
    const otp = generateSixDigitOtp();
    assert.match(otp, /^\d{6}$/);
  }
});

test('cosineSimilarity computes exact similarity for embedding vectors', () => {
  assert.equal(Math.round(cosineSimilarity([1, 0, 1], [1, 0, 1]) * 100), 100);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
});

test('dispatchOtpViaGoogle handles demo accounts and placeholder credentials safely', async () => {
  const prevApiUrl = env.googleOtpApiUrl;
  const prevEmail = env.googleOtpEmail;
  const prevPass = env.googleOtpAppPassword;
  env.googleOtpApiUrl = '';
  env.googleOtpEmail = 'your_gmail@gmail.com';
  env.googleOtpAppPassword = 'your_16_char_google_app_password';

  try {
    const demoResult = await dispatchOtpViaGoogle({
      to: 'student@nabhavidya.org',
      fullName: 'Arshdeep Singh',
      otp: '123456',
      role: 'STUDENT',
    });
    assert.equal(demoResult.provider, 'demo_preview');
    assert.equal(demoResult.devPreview, true);

    const devResult = await dispatchOtpViaGoogle({
      to: 'arshdeep@gmail.com',
      fullName: 'Arshdeep Singh',
      otp: '123456',
      role: 'STUDENT',
    });
    assert.equal(devResult.provider, 'dev_preview');
    assert.equal(devResult.devPreview, true);
  } finally {
    env.googleOtpApiUrl = prevApiUrl;
    env.googleOtpEmail = prevEmail;
    env.googleOtpAppPassword = prevPass;
  }
});
