const Notification = require('../models/Notification');

let ioInstance = null;

function setSocketIo(io) {
  ioInstance = io;
}

function getSocketIo() {
  return ioInstance;
}

async function notifyUsers({ userIds, title, message, type = 'SYSTEM', link = '', metadata = {} }) {
  if (!Array.isArray(userIds) || userIds.length === 0) return [];

  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  const docs = await Notification.insertMany(
    uniqueIds.map((userId) => ({
      userId,
      title,
      message,
      type,
      link,
      metadata,
    }))
  );

  if (ioInstance) {
    for (const doc of docs) {
      ioInstance.to(`user:${doc.userId}`).emit('notification:new', doc);
    }
  }

  return docs;
}

function broadcastEvent(room, event, payload) {
  if (ioInstance) {
    ioInstance.to(room).emit(event, payload);
  }
}

module.exports = {
  setSocketIo,
  getSocketIo,
  notifyUsers,
  broadcastEvent,
};
