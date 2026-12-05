import http from 'node:http';
import mongoose from 'mongoose';
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { io as ioc } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { attachSocketServer } from '../src/socket/index.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { Conversation } from '../src/models/Conversation.js';
import { Message } from '../src/models/Message.js';
import * as cloudinaryConfig from '../src/config/cloudinary.js';

let app, httpServer, ioServer, baseUrl;
let userA, userB, userC;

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
  userA = await registerUser('Alice', 'alice@example.com');
  userB = await registerUser('Bob', 'bob@example.com');
  userC = await registerUser('Charlie', 'charlie@example.com');
});

afterAll(async () => {
  ioServer.close();
  await new Promise((resolve) => httpServer.close(resolve));
  await teardownTestDB();
});

describe('Module 6: Delete Chat or Group Conversation', () => {
  it('deletes a direct chat, cascades messages & Cloudinary images, and broadcasts conversation:deleted', async () => {
    const destroyMock = vi.fn().mockResolvedValue({ result: 'ok' });
    vi.spyOn(cloudinaryConfig, 'getCloudinaryClient').mockReturnValue({
      uploader: {
        upload_stream: (_opts, cb) => ({
          end: () =>
            cb(null, {
              secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/chat-img.png',
              public_id: 'neochat/messages/chat-img',
              width: 300,
              height: 200,
              format: 'png',
            }),
        }),
        destroy: destroyMock,
      },
    });

    const convRes = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    expect(convRes.status).toBe(201);
    const convId = convRes.body.conversation._id;

    await request(app)
      .post(`/api/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ text: 'Hello Bob' });

    await request(app)
      .post(`/api/conversations/${convId}/messages/image`)
      .set('Authorization', `Bearer ${userB.token}`)
      .attach('image', VALID_PNG, { filename: 'photo.png', contentType: 'image/png' });

    const sockA = await connectClient(userA.token);
    const sockB = await connectClient(userB.token);

    const deletedPromiseA = new Promise((resolve) => {
      sockA.once('conversation:deleted', (payload) => resolve(payload));
    });
    const deletedPromiseB = new Promise((resolve) => {
      sockB.once('conversation:deleted', (payload) => resolve(payload));
    });

    // User B (either participant in direct chat) deletes the chat
    const delRes = await request(app)
      .delete(`/api/conversations/${convId}`)
      .set('Authorization', `Bearer ${userB.token}`);

    expect(delRes.status).toBe(200);
    expect(delRes.body).toEqual({ deleted: true, conversationId: convId });

    const [evA, evB] = await Promise.all([deletedPromiseA, deletedPromiseB]);
    expect(evA.conversationId).toBe(convId);
    expect(evB.conversationId).toBe(convId);

    sockA.disconnect();
    sockB.disconnect();

    expect(await Conversation.findById(convId)).toBeNull();
    expect(await Message.countDocuments({ conversation: convId })).toBe(0);
    expect(destroyMock).toHaveBeenCalledWith('neochat/messages/chat-img', {
      resource_type: 'image',
    });

    const listA = await request(app)
      .get('/api/conversations')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(listA.body.conversations).toHaveLength(0);
  });

  it('enforces admin-only deletion for groups and notifies all members on delete', async () => {
    const grpRes = await request(app)
      .post('/api/conversations/group')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        name: 'Squad Room',
        memberIds: [userB.user._id, userC.user._id],
      });
    expect(grpRes.status).toBe(201);
    const groupId = grpRes.body.conversation._id;

    await request(app)
      .post(`/api/conversations/${groupId}/messages`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ text: 'Group message' });

    // Non-admin member B cannot delete group
    const nonAdminDel = await request(app)
      .delete(`/api/conversations/${groupId}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(nonAdminDel.status).toBe(403);
    expect(await Conversation.findById(groupId)).not.toBeNull();
    expect(await Message.countDocuments({ conversation: groupId })).toBe(1);

    // Admin A can delete group and all members receive conversation:deleted
    const sockB = await connectClient(userB.token);
    const sockC = await connectClient(userC.token);

    const pB = new Promise((resolve) => sockB.once('conversation:deleted', resolve));
    const pC = new Promise((resolve) => sockC.once('conversation:deleted', resolve));

    const adminDel = await request(app)
      .delete(`/api/conversations/${groupId}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(adminDel.status).toBe(200);
    expect(adminDel.body.deleted).toBe(true);

    const [evB, evC] = await Promise.all([pB, pC]);
    expect(evB.conversationId).toBe(groupId);
    expect(evC.conversationId).toBe(groupId);

    sockB.disconnect();
    sockC.disconnect();

    expect(await Conversation.findById(groupId)).toBeNull();
    expect(await Message.countDocuments({ conversation: groupId })).toBe(0);
  });

  it('rejects unauthenticated, invalid ID, missing conversation, non-member, and tolerates Cloudinary errors', async () => {
    // Unauthenticated
    const unauth = await request(app).delete(`/api/conversations/${new mongoose.Types.ObjectId()}`);
    expect(unauth.status).toBe(401);

    // Invalid ID
    const invalid = await request(app)
      .delete('/api/conversations/not-a-valid-id')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(invalid.status).toBe(400);

    // Non-existent ID
    const missing = await request(app)
      .delete(`/api/conversations/${new mongoose.Types.ObjectId()}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(missing.status).toBe(404);

    // Non-member
    const convRes = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    const convId = convRes.body.conversation._id;

    const nonMember = await request(app)
      .delete(`/api/conversations/${convId}`)
      .set('Authorization', `Bearer ${userC.token}`);
    expect(nonMember.status).toBe(403);

    // Cloudinary destroy failure still succeeds DB deletion
    vi.spyOn(cloudinaryConfig, 'getCloudinaryClient').mockReturnValue({
      uploader: {
        upload_stream: (_opts, cb) => ({
          end: () =>
            cb(null, {
              secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/fail-cleanup.png',
              public_id: 'neochat/messages/fail-cleanup',
              width: 100,
              height: 100,
              format: 'png',
            }),
        }),
        destroy: vi.fn().mockRejectedValue(new Error('Cloudinary outage')),
      },
    });

    await request(app)
      .post(`/api/conversations/${convId}/messages/image`)
      .set('Authorization', `Bearer ${userA.token}`)
      .attach('image', VALID_PNG, { filename: 'photo.png', contentType: 'image/png' });

    const okDespiteCloudFail = await request(app)
      .delete(`/api/conversations/${convId}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(okDespiteCloudFail.status).toBe(200);
    expect(await Conversation.findById(convId)).toBeNull();
  });

  it('handles concurrent delete requests on the same direct chat without duplicate deletion', async () => {
    const convRes = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    const convId = convRes.body.conversation._id;

    const [resA, resB] = await Promise.all([
      request(app)
        .delete(`/api/conversations/${convId}`)
        .set('Authorization', `Bearer ${userA.token}`),
      request(app)
        .delete(`/api/conversations/${convId}`)
        .set('Authorization', `Bearer ${userB.token}`),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 404]);
    expect(await Conversation.findById(convId)).toBeNull();
  });
});
