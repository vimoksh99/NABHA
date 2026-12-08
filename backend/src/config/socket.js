const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('./env');
const { setSocketIo } = require('../services/notificationService');

function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) {
      return next(new Error('Authentication token missing for Socket.IO'));
    }
    try {
      const decoded = jwt.verify(token, env.jwtSecret);
      socket.user = decoded;
      return next();
    } catch (err) {
      return next(new Error('Invalid Socket.IO token'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, role } = socket.user;
    socket.join(`user:${userId}`);
    socket.join(`role:${role}`);
    socket.join('global');

    socket.on('course:join', (courseId) => {
      if (courseId) socket.join(`course:${courseId}`);
    });

    socket.on('course:leave', (courseId) => {
      if (courseId) socket.leave(`course:${courseId}`);
    });
  });

  setSocketIo(io);
  return io;
}

module.exports = {
  initSocketServer,
};
