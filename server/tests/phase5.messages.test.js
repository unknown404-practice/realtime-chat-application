import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import * as uploadService from '../src/services/uploadService.js';
import { Message } from '../src/models/Message.js';

const app = createApp();

let userA, userB;

async function registerUser(name, email) {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'password123',
  });
  return { token: res.body.token, user: res.body.user };
}

beforeAll(async () => {
  await setupTestDB();
});

beforeEach(async () => {
  await clearTestDB();
  userA = await registerUser('Alice', 'alice@example.com');
  userB = await registerUser('Bob', 'bob@example.com');
});

afterAll(async () => {
  await teardownTestDB();
});

describe('Phase 5: Reply, Edit, Delete Messages & Request ID', () => {
  it('returns X-Request-Id header on responses', async () => {
    const res = await request(app).get('/api/health/live');
    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeTruthy();

    const custom = await request(app)
      .get('/api/health/live')
      .set('X-Request-Id', 'req-custom-123');
    expect(custom.headers['x-request-id']).toBe('req-custom-123');
  });

  it('supports replyTo, editMessage (sender only), and soft deleteMessage', async () => {
    const convRes = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    const convId = convRes.body.conversation._id;

    // Create original message
    const m1 = await request(app)
      .post(`/api/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ text: 'Original hello' });
    expect(m1.status).toBe(201);
    const msgId = m1.body.message._id;

    // Reply to message
    const m2 = await request(app)
      .post(`/api/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ text: 'Reply hello', replyTo: msgId });
    expect(m2.status).toBe(201);
    expect(m2.body.message.replyTo?._id).toBe(msgId);
    expect(m2.body.message.replyTo?.text).toBe('Original hello');

    // Non-sender cannot edit
    const forbiddenEdit = await request(app)
      .patch(`/api/conversations/${convId}/messages/${msgId}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ text: 'Hacked' });
    expect(forbiddenEdit.status).toBe(403);

    // Sender can edit
    const okEdit = await request(app)
      .patch(`/api/conversations/${convId}/messages/${msgId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ text: 'Edited hello' });
    expect(okEdit.status).toBe(200);
    expect(okEdit.body.message.text).toBe('Edited hello');
    expect(okEdit.body.message.editedAt).toBeTruthy();

    // Non-sender in DM cannot delete
    const forbiddenDelete = await request(app)
      .delete(`/api/conversations/${convId}/messages/${msgId}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(forbiddenDelete.status).toBe(403);

    // Sender can soft-delete
    const spyDeleteCloud = vi
      .spyOn(uploadService, 'deleteCloudinaryImages')
      .mockResolvedValue([]);
    const okDelete = await request(app)
      .delete(`/api/conversations/${convId}/messages/${msgId}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(okDelete.status).toBe(200);
    expect(okDelete.body.message.deletedAt).toBeTruthy();
    expect(okDelete.body.message.text).toBe('');
    spyDeleteCloud.mockRestore();

    // Cannot edit a deleted message
    const editAfterDelete = await request(app)
      .patch(`/api/conversations/${convId}/messages/${msgId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ text: 'Too late' });
    expect(editAfterDelete.status).toBe(400);
  });

  it('paginates messages from 100 years in the past without error', async () => {
    const convRes = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    const convId = convRes.body.conversation._id;

    const centuryAgo = new Date('1926-01-01T00:00:00.000Z');
    const halfCenturyAgo = new Date('1976-06-15T12:00:00.000Z');
    await Message.create([
      {
        conversation: convId,
        sender: userA.user._id,
        text: 'From 1926',
        createdAt: centuryAgo,
        updatedAt: centuryAgo,
      },
      {
        conversation: convId,
        sender: userB.user._id,
        text: 'From 1976',
        createdAt: halfCenturyAgo,
        updatedAt: halfCenturyAgo,
      },
    ]);
    await request(app)
      .post(`/api/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ text: 'From today' });

    const page1 = await request(app)
      .get(`/api/conversations/${convId}/messages?limit=2`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.hasMore).toBe(true);
    expect(page1.body.messages.map((m) => m.text)).toEqual(['From 1976', 'From today']);

    const page2 = await request(app)
      .get(
        `/api/conversations/${convId}/messages?limit=2&before=${encodeURIComponent(page1.body.nextCursor)}`
      )
      .set('Authorization', `Bearer ${userA.token}`);
    expect(page2.status).toBe(200);
    expect(page2.body.hasMore).toBe(false);
    expect(page2.body.messages.map((m) => m.text)).toEqual(['From 1926']);
  });
});
