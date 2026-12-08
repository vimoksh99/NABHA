const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const env = require('../config/env');
const OtpVerification = require('../models/OtpVerification');
const ApiError = require('../utils/ApiError');

let gmailTransporter = null;

function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function hasValidGoogleOtpApiUrl() {
  return Boolean(env.googleOtpApiUrl && /^https?:\/\//i.test(env.googleOtpApiUrl.trim()));
}

function hasValidGoogleSmtp() {
  return Boolean(
    env.googleOtpEmail &&
      env.googleOtpAppPassword &&
      !env.googleOtpEmail.startsWith('your_gmail') &&
      !env.googleOtpAppPassword.startsWith('your_16_char')
  );
}

function getGmailTransporter() {
  if (gmailTransporter) return gmailTransporter;
  if (!hasValidGoogleSmtp()) return null;

  gmailTransporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    family: 4,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: {
      user: env.googleOtpEmail.trim(),
      pass: env.googleOtpAppPassword.trim(),
    },
  });
  return gmailTransporter;
}

function buildOtpHtml({ fullName, otp, role, purpose = 'LOGIN' }) {
  const actionText =
    purpose === 'PASSWORD_RESET'
      ? `reset the password for your <strong>${role}</strong> account`
      : `sign in to your <strong>${role}</strong> account`;
  return `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #0f766e, #059669); padding: 24px; color: #ffffff;">
        <h2 style="margin: 0; font-size: 22px;">Nabha Vidya Digital Learning</h2>
        <p style="margin: 4px 0 0; opacity: 0.9; font-size: 13px;">Empowering Rural Schools in Nabha, Punjab</p>
      </div>
      <div style="padding: 24px; background: #ffffff; color: #1e293b;">
        <p>Sat Sri Akal / Hello <strong>${fullName}</strong>,</p>
        <p>Your 6-digit OTP to ${actionText} is:</p>
        <div style="margin: 24px 0; padding: 16px; background: #f0fdfa; border: 2px dashed #0f766e; border-radius: 10px; text-align: center;">
          <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #0f766e;">${otp}</span>
        </div>
        <p style="font-size: 13px; color: #475569;">
          Valid for <strong>${env.otpExpiryMinutes} minutes</strong> and single-use only.
        </p>
      </div>
    </div>
  `;
}

async function dispatchOtpViaGoogle({ to, fullName, otp, role, purpose = 'LOGIN' }) {
  const subject =
    purpose === 'PASSWORD_RESET'
      ? `Nabha Vidya Password Reset OTP: ${otp}`
      : `Nabha Vidya Login OTP: ${otp}`;
  const html = buildOtpHtml({ fullName, otp, role, purpose });

  // Built-in demo domain (@nabhavidya.org) uses instant on-screen OTP preview without bouncing external mail
  if (to.endsWith('@nabhavidya.org')) {
    console.log(`[OTP] Demo account OTP for ${to} (${role}): ${otp}`);
    return { provider: 'demo_preview', delivered: false, devPreview: true };
  }

  // Option 1: Google Apps Script / Google OTP HTTP API endpoint (HTTPS port 443 — works on Render Free Tier)
  if (hasValidGoogleOtpApiUrl()) {
    const res = await fetch(env.googleOtpApiUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, subject, otp, fullName, role, html }),
      redirect: 'follow',
      signal: AbortSignal.timeout(12000),
    });
    const text = await res.text();
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        'Google Apps Script returned 403 Forbidden. In Apps Script: Deploy -> Manage deployments -> Edit -> set "Who has access" to "Anyone" (deploy with a personal @gmail.com account if a college/Workspace account restricts public access).'
      );
    }
    if (!res.ok) {
      throw new Error(`Google OTP API returned status ${res.status}: ${text.slice(0, 150)}`);
    }
    if (text.trim().startsWith('<')) {
      throw new Error('Google OTP API returned HTML error/login page instead of JSON. Check Apps Script deployment access ("Anyone") and script logs.');
    }
    return { provider: 'google_otp_api', delivered: true, devPreview: false };
  }

  // Option 2: Google Gmail SMTP via Nodemailer + Google App Password
  const transporter = getGmailTransporter();
  if (transporter) {
    await transporter.sendMail({
      from: `Nabha Vidya <${env.googleOtpEmail.trim()}>`,
      to,
      subject,
      html,
    });
    return { provider: 'google_gmail_smtp', delivered: true, devPreview: false };
  }

  // Development preview fallback when Google OTP credentials are not yet configured
  console.log(`[OTP] Google OTP credentials not set. Preview code for ${to} (${role}): ${otp}`);
  return { provider: 'dev_preview', delivered: false, devPreview: true };
}

async function createAndSendOtp({ user, purpose = 'LOGIN' }) {
  const normalizedEmail = user.email.toLowerCase().trim();
  const otp = generateSixDigitOtp();
  const otpHash = await bcrypt.hash(otp, 10);
  const expiresAt = new Date(Date.now() + env.otpExpiryMinutes * 60 * 1000);

  await OtpVerification.updateMany(
    { email: normalizedEmail, purpose, isUsed: false },
    { $set: { isUsed: true } }
  );

  await OtpVerification.create({
    email: normalizedEmail,
    userId: String(user._id || user.id),
    role: user.role,
    purpose,
    otpHash,
    attempts: 0,
    maxAttempts: env.otpMaxAttempts,
    isUsed: false,
    expiresAt,
  });

  const delivery = await dispatchOtpViaGoogle({
    to: normalizedEmail,
    fullName: user.fullName,
    otp,
    role: user.role,
    purpose,
  });

  return {
    provider: delivery.provider,
    delivered: delivery.delivered,
    expiresInSeconds: env.otpExpiryMinutes * 60,
    ...(delivery.provider === 'demo_preview' || (delivery.devPreview && env.nodeEnv !== 'production')
      ? { devOtp: otp }
      : {}),
  };
}

async function createAndSendLoginOtp({ user }) {
  return createAndSendOtp({ user, purpose: 'LOGIN' });
}

async function verifyOtpCode({ email, role, otp, purpose = 'LOGIN' }) {
  const normalizedEmail = email.toLowerCase().trim();
  const record = await OtpVerification.findOne({
    email: normalizedEmail,
    role,
    purpose,
    isUsed: false,
  }).sort({ createdAt: -1 });

  if (!record) {
    throw new ApiError(400, 'No active OTP found. Please request a new OTP.');
  }

  if (record.expiresAt < new Date()) {
    record.isUsed = true;
    await record.save();
    throw new ApiError(400, 'OTP has expired. Please login again to receive a new OTP.');
  }

  if (record.attempts >= record.maxAttempts) {
    record.isUsed = true;
    await record.save();
    throw new ApiError(429, 'Maximum OTP verification attempts exceeded. Please request a new OTP.');
  }

  const isValid = await bcrypt.compare(String(otp).trim(), record.otpHash);
  if (!isValid) {
    record.attempts += 1;
    if (record.attempts >= record.maxAttempts) {
      record.isUsed = true;
    }
    await record.save();
    const remaining = Math.max(0, record.maxAttempts - record.attempts);
    throw new ApiError(400, `Invalid OTP. ${remaining} attempt(s) remaining.`);
  }

  record.isUsed = true;
  await record.save();
  return record;
}

async function verifyLoginOtp({ email, role, otp }) {
  return verifyOtpCode({ email, role, otp, purpose: 'LOGIN' });
}

module.exports = {
  generateSixDigitOtp,
  dispatchOtpViaGoogle,
  createAndSendOtp,
  createAndSendLoginOtp,
  verifyOtpCode,
  verifyLoginOtp,
};
