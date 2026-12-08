import http from 'node:http';
import { env, validateEnv } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { attachSocketServer } from './socket/index.js';
import { logError, logInfo } from './utils/logger.js';

async function start() {
  validateEnv();
  await connectDB(env.mongodbUri);

  const app = createApp();
  const server = http.createServer(app);
  const io = attachSocketServer(server, app);

  server.listen(env.port, () => {
    logInfo('server_started', { port: env.port, env: env.nodeEnv });
  });

  let isShuttingDown = false;
  const shutdown = async () => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logInfo('server_shutting_down');

    const forceTimer = setTimeout(() => {
      process.exit(1);
    }, 10000);
    forceTimer.unref();

    try {
      io.close();
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
      await disconnectDB();
      clearTimeout(forceTimer);
      process.exit(0);
    } catch {
      process.exit(1);
    }
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  logError('server_start_failed', { error: err?.message });
  process.exit(1);
});
