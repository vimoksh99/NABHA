# NABHA VIDYA – Digital Learning Platform

A full-stack digital learning platform designed for rural school students (Classes 6–12) in Nabha, Punjab, with support for **English, Punjabi (ਪੰਜਾਬੀ), and Hindi (हिन्दी)**.

## Project Structure

```
NABHA/
├── backend/     # Node.js + Express.js REST API (/api/v1), Socket.IO, MongoDB (Mongoose), JWT, Google Gemini API
├── frontend/    # Pure HTML5 + Tailwind CSS + Vanilla JavaScript (Zero Vite, Zero React)
└── docker-compose.yml
```

## Environment Variables (`backend/.env`)

Configure MongoDB, JWT, Google Gemini API, and Google OTP delivery in `backend/.env`:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/nabha_vidya
JWT_SECRET=nabha_vidya_dev_jwt_secret_2026
GOOGLE_API_KEY=your_google_gemini_api_key
GOOGLE_OTP_EMAIL=your_gmail@gmail.com
GOOGLE_OTP_APP_PASSWORD=your_16_char_google_app_password
GOOGLE_OTP_API_URL=
```

- Use `GOOGLE_OTP_EMAIL` + `GOOGLE_OTP_APP_PASSWORD` for **Google Gmail SMTP**, or set `GOOGLE_OTP_API_URL` if using a **Google Apps Script Mail API** webhook.

## Quick Start

### 1. Start Backend (`http://localhost:5000`)
```bash
cd backend
npm install
npm run seed
npm start
```

### 2. Start Frontend (`http://localhost:3000`)
```bash
cd frontend
npm start
```

Open `http://localhost:3000` in your browser!

### Demo Accounts (after `npm run seed`, password: `Nabha@1234`)
- **Admin**: `admin@nabhavidya.org`
- **Teacher**: `teacher@nabhavidya.org`
- **Student**: `student@nabhavidya.org`

### Running Tests
```bash
cd backend
npm test
```
