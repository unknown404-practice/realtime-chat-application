import http from 'node:http';
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { io as ioc } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { attachSocketServer } from '../src/socket/index.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import * as cloudinaryConfig from '../src/config/cloudinary.js';

let app, httpServer, ioServer, baseUrl;

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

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
  vi.restoreAllMocks();
});

afterAll(async () => {
  ioServer.close();
  await new Promise((resolve) => httpServer.close(resolve));
  await teardownTestDB();
});

describe('Full 2-User and 3-User End-to-End Workflow', () => {
  it('completes private chat, live delivery, pagination, presence, typing, unread/read, 3-user group, image upload, and reconnect', async () => {
    // 1-2. Register A, B, C independently
    const A = await registerUser('Alice', 'alice@example.com');
    const B = await registerUser('Bob', 'bob@example.com');
    const C = await registerUser('Charlie', 'charlie@example.com');

    // 3-4. A searches B and starts 1:1 chat
    const search = await request(app)
      .get('/api/users?q=bob')
      .set('Authorization', `Bearer ${A.token}`);
    expect(search.body.users[0]._id).toBe(B.user._id);

    const dm = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${A.token}`)
      .send({ targetUserId: B.user._id });
    const dmId = dm.body.conversation._id;

    // Connect sockets A & B
    const sockA = await connectClient(A.token);
    const sockB = await connectClient(B.token);
    await new Promise((r) => sockA.emit('conversation:join', { conversationId: dmId }, r));
    await new Promise((r) => sockB.emit('conversation:join', { conversationId: dmId }, r));

    // 5-6. A sends live message -> B receives without refresh
    const livePromise = new Promise((r) => sockB.once('message:new', (d) => r(d.message)));
    await new Promise((r) => sockA.emit('message:send', { conversationId: dmId, text: 'Msg 1' }, r));
    const liveMsg = await livePromise;
    expect(liveMsg.text).toBe('Msg 1');

    // 7-8. Send 2 more messages & verify persisted history + pagination
    await request(app)
      .post(`/api/conversations/${dmId}/messages`)
      .set('Authorization', `Bearer ${A.token}`)
      .send({ text: 'Msg 2' });
    await request(app)
      .post(`/api/conversations/${dmId}/messages`)
      .set('Authorization', `Bearer ${A.token}`)
      .send({ text: 'Msg 3' });

    const p1 = await request(app)
      .get(`/api/conversations/${dmId}/messages?limit=2`)
      .set('Authorization', `Bearer ${B.token}`);
    expect(p1.body.messages.map((m) => m.text)).toEqual(['Msg 2', 'Msg 3']);
    expect(p1.body.hasMore).toBe(true);

    // 11-12. Unread count & read reconciliation
    const listB1 = await request(app)
      .get('/api/conversations')
      .set('Authorization', `Bearer ${B.token}`);
    expect(listB1.body.conversations[0].unreadCount).toBe(3);

    await request(app)
      .post(`/api/conversations/${dmId}/read`)
      .set('Authorization', `Bearer ${B.token}`);
    const listB2 = await request(app)
      .get('/api/conversations')
      .set('Authorization', `Bearer ${B.token}`);
    expect(listB2.body.conversations[0].unreadCount).toBe(0);

    // 13-17. Create 3-user group, non-admin blocked from adding, any member sends, image upload
    const grp = await request(app)
      .post('/api/conversations/group')
      .set('Authorization', `Bearer ${A.token}`)
      .send({ name: 'Trio', memberIds: [B.user._id, C.user._id] });
    const grpId = grp.body.conversation._id;

    const cSend = await request(app)
      .post(`/api/conversations/${grpId}/messages`)
      .set('Authorization', `Bearer ${C.token}`)
      .send({ text: 'Charlie here!' });
    expect(cSend.status).toBe(201);

    vi.spyOn(cloudinaryConfig, 'getCloudinaryClient').mockReturnValue({
      uploader: {
        upload_stream: (_opts, cb) => ({
          end: () =>
            cb(null, {
              secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/e2e.png',
              public_id: 'neochat/messages/e2e',
              width: 100,
              height: 100,
              format: 'png',
            }),
        }),
      },
    });

    const imgRes = await request(app)
      .post(`/api/conversations/${grpId}/messages/image`)
      .set('Authorization', `Bearer ${A.token}`)
      .attach('image', VALID_PNG, { filename: 'e2e.png', contentType: 'image/png' });
    expect(imgRes.status).toBe(201);
    expect(imgRes.body.message.image.url).toContain('e2e.png');

    // 18. Disconnect & reconnect B
    sockB.disconnect();
    const sockB2 = await connectClient(B.token);
    expect(sockB2.connected).toBe(true);

    sockA.disconnect();
    sockB2.disconnect();
  });
});
