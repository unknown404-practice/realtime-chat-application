import http from 'node:http';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { io as ioc } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { attachSocketServer } from '../src/socket/index.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';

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

describe('Module 4: Presence, Typing & Unread Counts', () => {
  it('tracks multi-socket presence without marking user offline on first disconnect and scopes presence to contacts', async () => {
    // Create a DM between A and B so they are contacts; C has no shared conversation with A
    await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });

    const sockB = await connectClient(userB.token);
    const sockC = await connectClient(userC.token);
    const eventsB = [];
    const eventsC = [];
    sockB.on('presence:update', (ev) => {
      if (ev.userId === userA.user._id) eventsB.push(ev);
    });
    sockC.on('presence:update', (ev) => {
      if (ev.userId === userA.user._id) eventsC.push(ev);
    });

    const sockA1 = await connectClient(userA.token);
    const sockA2 = await connectClient(userA.token);

    await new Promise((r) => setTimeout(r, 60));
    expect(eventsB.filter((e) => e.isOnline)).toHaveLength(1);
    expect(eventsC).toHaveLength(0);

    // Disconnect first socket -> A should still be online
    sockA1.disconnect();
    await new Promise((r) => setTimeout(r, 60));
    expect(eventsB.filter((e) => !e.isOnline)).toHaveLength(0);

    // Disconnect second socket -> A becomes offline
    sockA2.disconnect();
    await new Promise((r) => setTimeout(r, 60));
    expect(eventsB.filter((e) => !e.isOnline)).toHaveLength(1);

    sockB.disconnect();
    sockC.disconnect();
  });

  it('scopes typing events to conversation and clears on disconnect', async () => {
    const dm = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    const convId = dm.body.conversation._id;

    const sockA = await connectClient(userA.token);
    const sockB = await connectClient(userB.token);
    const sockC = await connectClient(userC.token);

    try {
      await new Promise((res) => sockA.emit('conversation:join', { conversationId: convId }, res));
      await new Promise((res) => sockB.emit('conversation:join', { conversationId: convId }, res));

      const bTyping = [];
      const cTyping = [];
      sockB.on('typing:update', (ev) => bTyping.push(ev));
      sockC.on('typing:update', (ev) => cTyping.push(ev));

      sockA.emit('typing:start', { conversationId: convId });
      await new Promise((r) => setTimeout(r, 50));
      expect(bTyping).toHaveLength(1);
      expect(bTyping[0].isTyping).toBe(true);
      expect(cTyping).toHaveLength(0);

      // Disconnect A -> B receives typing stop
      sockA.disconnect();
      await new Promise((r) => setTimeout(r, 50));
      expect(bTyping).toHaveLength(2);
      expect(bTyping[1].isTyping).toBe(false);
    } finally {
      sockA.disconnect();
      sockB.disconnect();
      sockC.disconnect();
    }
  });

  it('tracks durable unread counts and resets them when conversation is marked read', async () => {
    const dm = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    const convId = dm.body.conversation._id;

    await request(app)
      .post(`/api/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ text: 'Unread 1' });
    await request(app)
      .post(`/api/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ text: 'Unread 2' });

    const listA = await request(app)
      .get('/api/conversations')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(listA.body.conversations[0].unreadCount).toBe(0);

    const listB = await request(app)
      .get('/api/conversations')
      .set('Authorization', `Bearer ${userB.token}`);
    expect(listB.body.conversations[0].unreadCount).toBe(2);

    const readRes = await request(app)
      .post(`/api/conversations/${convId}/read`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.unreadCount).toBe(0);

    const listBAfter = await request(app)
      .get('/api/conversations')
      .set('Authorization', `Bearer ${userB.token}`);
    expect(listBAfter.body.conversations[0].unreadCount).toBe(0);
  });

  it('delivers typing updates to conversation members even when not joined to conv room, and syncs presence via presence:sync', async () => {
    const dm = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    const convId = dm.body.conversation._id;

    const sockA = await connectClient(userA.token);
    const sockB = await connectClient(userB.token); // Intentionally NOT joining conv:${convId}
    const sockC = await connectClient(userC.token);

    try {
      const bTyping = [];
      const cTyping = [];
      sockB.on('typing:update', (ev) => bTyping.push(ev));
      sockC.on('typing:update', (ev) => cTyping.push(ev));

      sockA.emit('typing:start', { conversationId: convId });
      await new Promise((r) => setTimeout(r, 60));

      expect(bTyping).toHaveLength(1);
      expect(bTyping[0]).toMatchObject({ conversationId: convId, userId: userA.user._id, isTyping: true });
      expect(cTyping).toHaveLength(0);

      sockA.emit('typing:stop', { conversationId: convId });
      await new Promise((r) => setTimeout(r, 60));
      expect(bTyping).toHaveLength(2);
      expect(bTyping[1].isTyping).toBe(false);

      const syncRes = await new Promise((resolve) => sockB.emit('presence:sync', resolve));
      expect(syncRes.ok).toBe(true);
      expect(syncRes.onlineUserIds).toEqual(
        expect.arrayContaining([userA.user._id, userB.user._id])
      );
      expect(syncRes.onlineUserIds).not.toContain(userC.user._id);
    } finally {
      sockA.disconnect();
      sockB.disconnect();
      sockC.disconnect();
    }
  });

  it('keeps typing active while another tab of the same user is still typing', async () => {
    const dm = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    const convId = dm.body.conversation._id;

    const sockA1 = await connectClient(userA.token);
    const sockA2 = await connectClient(userA.token);
    const sockB = await connectClient(userB.token);

    try {
      const bTyping = [];
      sockB.on('typing:update', (ev) => bTyping.push(ev));

      sockA1.emit('typing:start', { conversationId: convId });
      sockA2.emit('typing:start', { conversationId: convId });
      await new Promise((r) => setTimeout(r, 60));

      expect(bTyping.filter((e) => e.isTyping)).toHaveLength(1);

      sockA1.disconnect();
      await new Promise((r) => setTimeout(r, 60));
      expect(bTyping.filter((e) => !e.isTyping)).toHaveLength(0);

      sockA2.disconnect();
      await new Promise((r) => setTimeout(r, 60));
      expect(bTyping.filter((e) => !e.isTyping)).toHaveLength(1);
    } finally {
      sockA1.disconnect();
      sockA2.disconnect();
      sockB.disconnect();
    }
  });

  it('auto-clears stale typing after typingTimeoutMs when client never sends typing:stop', async () => {
    const dm = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    const convId = dm.body.conversation._id;

    const fastApp = createApp();
    const fastHttp = http.createServer(fastApp);
    const fastIo = attachSocketServer(fastHttp, fastApp, { typingTimeoutMs: 120 });
    await new Promise((resolve) => fastHttp.listen(0, resolve));
    const fastUrl = `http://127.0.0.1:${fastHttp.address().port}`;

    const connectFast = (token) =>
      new Promise((resolve, reject) => {
        const c = ioc(fastUrl, { auth: { token }, transports: ['websocket'], forceNew: true });
        c.on('connect', () => resolve(c));
        c.on('connect_error', reject);
      });

    const sockA = await connectFast(userA.token);
    const sockB = await connectFast(userB.token);

    try {
      const bTyping = [];
      sockB.on('typing:update', (ev) => bTyping.push(ev));

      sockA.emit('typing:start', { conversationId: convId });
      await new Promise((r) => setTimeout(r, 50));
      expect(bTyping).toHaveLength(1);
      expect(bTyping[0].isTyping).toBe(true);

      await new Promise((r) => setTimeout(r, 150));
      expect(bTyping).toHaveLength(2);
      expect(bTyping[1].isTyping).toBe(false);
    } finally {
      sockA.disconnect();
      sockB.disconnect();
      fastIo.close();
      await new Promise((resolve) => fastHttp.close(resolve));
    }
  });

  it('clears typing immediately on REST message send and cross-tab socket message:send', async () => {
    const dm = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    const convId = dm.body.conversation._id;

    const sockA1 = await connectClient(userA.token);
    const sockA2 = await connectClient(userA.token);
    const sockB = await connectClient(userB.token); // Not joined to conv room

    try {
      const bTyping = [];
      sockB.on('typing:update', (ev) => bTyping.push(ev));

      // Tab 1 starts typing, REST sends a message -> typing cleared immediately
      sockA1.emit('typing:start', { conversationId: convId });
      await new Promise((r) => setTimeout(r, 50));
      expect(bTyping.filter((e) => e.isTyping)).toHaveLength(1);

      await request(app)
        .post(`/api/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ text: 'Sent via REST' });
      await new Promise((r) => setTimeout(r, 50));
      expect(bTyping.filter((e) => !e.isTyping)).toHaveLength(1);

      // Tab 1 starts typing again, Tab 2 sends via socket -> typing cleared immediately
      sockA1.emit('typing:start', { conversationId: convId });
      await new Promise((r) => setTimeout(r, 50));
      expect(bTyping.filter((e) => e.isTyping)).toHaveLength(2);

      await new Promise((resolve) =>
        sockA2.emit('message:send', { conversationId: convId, text: 'Sent from Tab 2' }, resolve)
      );
      await new Promise((r) => setTimeout(r, 50));
      expect(bTyping.filter((e) => !e.isTyping)).toHaveLength(2);
    } finally {
      sockA1.disconnect();
      sockA2.disconnect();
      sockB.disconnect();
    }
  });

  it('clears active typing timers when a conversation is deleted', async () => {
    const dm = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    const convId = dm.body.conversation._id;

    const fastApp = createApp();
    const fastHttp = http.createServer(fastApp);
    const fastIo = attachSocketServer(fastHttp, fastApp, { typingTimeoutMs: 120 });
    await new Promise((resolve) => fastHttp.listen(0, resolve));
    const fastUrl = `http://127.0.0.1:${fastHttp.address().port}`;

    const connectFast = (token) =>
      new Promise((resolve, reject) => {
        const c = ioc(fastUrl, { auth: { token }, transports: ['websocket'], forceNew: true });
        c.on('connect', () => resolve(c));
        c.on('connect_error', reject);
      });

    const sockA = await connectFast(userA.token);
    const sockB = await connectFast(userB.token);

    try {
      const bTyping = [];
      sockB.on('typing:update', (ev) => bTyping.push(ev));

      sockA.emit('typing:start', { conversationId: convId });
      await new Promise((r) => setTimeout(r, 50));
      expect(bTyping).toHaveLength(1);

      // Delete conversation via REST
      const delRes = await request(fastApp)
        .delete(`/api/conversations/${convId}`)
        .set('Authorization', `Bearer ${userA.token}`);
      expect(delRes.status).toBe(200);

      // Wait past typingTimeoutMs: no stale typing:update(false) should fire
      await new Promise((r) => setTimeout(r, 150));
      expect(bTyping).toHaveLength(1);
    } finally {
      sockA.disconnect();
      sockB.disconnect();
      fastIo.close();
      await new Promise((resolve) => fastHttp.close(resolve));
    }
  });
});
