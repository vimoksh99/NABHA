const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const authenticate = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new ApiError(401, 'Authentication required. Missing Bearer token.');
  }

  const token = authHeader.split(' ')[1];
  let decoded;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch (err) {
    throw new ApiError(401, 'Invalid or expired authentication token.');
  }

  const user = await User.findById(decoded.userId)
    .select('-passwordHash')
    .populate('studentProfile.schoolId', 'name code villageOrTown district')
    .populate('teacherProfile.schoolId', 'name code villageOrTown district')
    .lean();

  if (!user) {
    throw new ApiError(401, 'Account not found.');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Your account has been deactivated by an administrator.');
  }

  req.user = { ...user, id: String(user._id) };
  next();
});

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          `Access denied. Required role(s): ${allowedRoles.join(', ')}.`
        )
      );
    }
    return next();
  };
}

module.exports = {
  authenticate,
  authorize,
};
