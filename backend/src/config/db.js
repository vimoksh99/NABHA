const mongoose = require('mongoose');
const env = require('./env');

async function connectDatabases() {
  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI is required in .env');
  }

  await mongoose.connect(env.mongodbUri);
  console.log('[MongoDB] Connected via Mongoose ODM');
}

async function disconnectDatabases() {
  await mongoose.disconnect();
}

module.exports = {
  mongoose,
  connectDatabases,
  disconnectDatabases,
};
