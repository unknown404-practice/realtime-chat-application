import http from 'node:http';
import { env, validateEnv } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { attachSocketServer } from './socket/index.js';

async function start() {
  validateEnv();
  await connectDB(env.mongodbUri);

  const app = createApp();
  const server = http.createServer(app);
  const io = attachSocketServer(server, app);

  server.listen(env.port, () => {
    console.log(`Server listening on port ${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async () => {
    console.log('Shutting down server...');
    io.close();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
