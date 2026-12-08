const dotenv = require('dotenv');
dotenv.config();

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/nabha_vidya',
  jwtSecret: process.env.JWT_SECRET || 'nabha_vidya_dev_jwt_secret_2026',
  jwtExpiresIn: '7d',
  googleApiKey: process.env.GOOGLE_API_KEY || '',
  googleOtpEmail: process.env.GOOGLE_OTP_EMAIL || '',
  googleOtpAppPassword: process.env.GOOGLE_OTP_APP_PASSWORD || '',
  googleOtpApiUrl: process.env.GOOGLE_OTP_API_URL || '',
  geminiModel: 'gemini-2.0-flash',
  geminiEmbeddingModel: 'text-embedding-004',
  otpExpiryMinutes: 5,
  otpMaxAttempts: 5,
  loginMaxAttempts: 5,
  loginLockMinutes: 15,
  maxFileSizeMb: 25,
  uploadDir: 'uploads',
};

module.exports = env;
