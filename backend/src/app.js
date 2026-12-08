const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const apiV1Routes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(cors({ origin: true, credentials: true }));

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please slow down.' },
});

app.use('/api', globalLimiter);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

if (env.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}

app.use('/uploads', express.static(path.resolve(process.cwd(), env.uploadDir)));

app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    name: 'Nabha Vidya Digital Learning Platform API',
    version: '1.0.0',
    health: '/api/v1/health',
  });
});

app.use('/api/v1', apiV1Routes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
