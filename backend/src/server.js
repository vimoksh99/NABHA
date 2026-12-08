const http = require('http');
const env = require('./config/env');
const { connectDatabases, disconnectDatabases } = require('./config/db');
const { initSocketServer } = require('./config/socket');
const app = require('./app');

async function startServer() {
  try {
    await connectDatabases();
    const httpServer = http.createServer(app);
    initSocketServer(httpServer);

    httpServer.listen(env.port, () => {
      console.log(`Nabha Vidya server listening on http://localhost:${env.port}`);
      console.log(`REST API v1 base URL: http://localhost:${env.port}/api/v1`);
    });

    const shutdown = async (signal) => {
      console.log(`\nReceived ${signal}. Closing server gracefully...`);
      httpServer.close(async () => {
        await disconnectDatabases();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('Failed to start Nabha Vidya server:', err);
    process.exit(1);
  }
}

startServer();
