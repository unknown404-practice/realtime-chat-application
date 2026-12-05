import http from 'node:http';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { io as ioc } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { attachSocketServer } from '../src/socket/index.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { Message } from '../src/models/Message.js';

let app, httpServer, ioServer, baseUrl;
let userA, userB, userC;

async function registerUser(name, email) {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'password123',
  });
  return { token: res.body.token, user: res.body.user };
}

function connectClient(token) {
  return new Promise((resolve, reject) => {
    const client = ioc(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
    });
    client.on('connect', () => resolve(client));
    client.on('connect_error', (err) => reject(err));
  });
}

beforeAll(async () => {
  await setupTestDB();
  app = createApp();
  httpServer = http.createServer(app);
  ioServer = attachSocketServer(httpServer, app);
  await new Promise((resolve) => httpServer.listen(0, resolve));
  const { port } = httpServer.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

beforeEach(async () => {
  await clearTestDB();
  userA = await registerUser('Alice', 'alice@example.com');
  userB = await registerUser('Bob', 'bob@example.com');
  userC = await registerUser('Charlie', 'charlie@example.com');
});

afterAll(async () => {
  ioServer.close();
  await new Promise((resolve) => httpServer.close(resolve));
  await teardownTestDB();
});

describe('Module 3: Live Messaging with Socket.io', () => {
  it('rejects unauthenticated and invalid socket tokens', async () => {
    await expect(connectClient('')).rejects.toThrow();
    await expect(connectClient('invalid.token.here')).rejects.toThrow();
  });

  it('delivers persisted messages live between two authenticated users and blocks non-members', async () => {
    const dm = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    const convId = dm.body.conversation._id;

    const sockA = await connectClient(userA.token);
    const sockB = await connectClient(userB.token);
    const sockC = await connectClient(userC.token);

    try {
      const joinA = await new Promise((res) =>
        sockA.emit('conversation:join', { conversationId: convId }, res)
      );
      const joinB = await new Promise((res) =>
        sockB.emit('conversation:join', { conversationId: convId }, res)
      );
      const joinC = await new Promise((res) =>
        sockC.emit('conversation:join', { conversationId: convId }, res)
      );

      expect(joinA.ok).toBe(true);
      expect(joinB.ok).toBe(true);
      expect(joinC.ok).toBe(false);

      // Non-member C cannot send
      const cSend = await new Promise((res) =>
        sockC.emit('message:send', { conversationId: convId, text: 'Intruder' }, res)
      );
      expect(cSend.ok).toBe(false);

      // A sends live message -> B receives without refresh -> persisted in MongoDB
      const receivedByB = new Promise((resolve) => {
        sockB.once('message:new', (data) => resolve(data.message));
      });

      const ackA = await new Promise((res) =>
        sockA.emit('message:send', { conversationId: convId, text: 'Hello live!' }, res)
      );
      expect(ackA.ok).toBe(true);
      expect(ackA.message.text).toBe('Hello live!');

      const msgB = await receivedByB;
      expect(msgB._id).toBe(ackA.message._id);
      expect(msgB.text).toBe('Hello live!');

      const dbMsg = await Message.findById(ackA.message._id);
      expect(dbMsg).toBeTruthy();
      expect(dbMsg.text).toBe('Hello live!');
    } finally {
      sockA.disconnect();
      sockB.disconnect();
      sockC.disconnect();
    }
  });
});
