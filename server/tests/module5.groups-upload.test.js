import http from 'node:http';
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { io as ioc } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { attachSocketServer } from '../src/socket/index.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { Message } from '../src/models/Message.js';
import * as cloudinaryConfig from '../src/config/cloudinary.js';

let app, httpServer, ioServer, baseUrl;
let userA, userB, userC, userD;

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
  userD = await registerUser('Diana', 'diana@example.com');
});

afterAll(async () => {
  ioServer.close();
  await new Promise((resolve) => httpServer.close(resolve));
  await teardownTestDB();
});

describe('Module 5: Groups & Image Uploads', () => {
  it('creates a 3-user group, enforces admin-only member addition, and lets any member send', async () => {
    const grp = await request(app)
      .post('/api/conversations/group')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        name: 'Design Squad',
        memberIds: [userB.user._id, userC.user._id],
      });

    expect(grp.status).toBe(201);
    const groupId = grp.body.conversation._id;
    expect(grp.body.conversation.type).toBe('group');
    expect(grp.body.conversation.admin._id).toBe(userA.user._id);
    expect(grp.body.conversation.members).toHaveLength(3);

    // Non-admin B cannot add Diana
    const nonAdminAdd = await request(app)
      .post(`/api/conversations/${groupId}/members`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ memberIds: [userD.user._id] });
    expect(nonAdminAdd.status).toBe(403);

    // Admin A can add Diana
    const adminAdd = await request(app)
      .post(`/api/conversations/${groupId}/members`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ memberIds: [userD.user._id] });
    expect(adminAdd.status).toBe(200);
    expect(adminAdd.body.conversation.members).toHaveLength(4);

    // Any member (B) can send a message
    const bSend = await request(app)
      .post(`/api/conversations/${groupId}/messages`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ text: 'Hey team!' });
    expect(bSend.status).toBe(201);
    expect(bSend.body.message.text).toBe('Hey team!');

    // Admin A can rename group; non-admin B cannot
    const nonAdminRename = await request(app)
      .patch(`/api/conversations/${groupId}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ name: 'Hacked Name' });
    expect(nonAdminRename.status).toBe(403);

    const adminRename = await request(app)
      .patch(`/api/conversations/${groupId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Design Crew' });
    expect(adminRename.status).toBe(200);
    expect(adminRename.body.conversation.name).toBe('Design Crew');

    // Non-admin B cannot remove C, but C can leave (remove self)
    const nonAdminRemove = await request(app)
      .delete(`/api/conversations/${groupId}/members/${userC.user._id}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(nonAdminRemove.status).toBe(403);

    const selfLeave = await request(app)
      .delete(`/api/conversations/${groupId}/members/${userC.user._id}`)
      .set('Authorization', `Bearer ${userC.token}`);
    expect(selfLeave.status).toBe(200);
    expect(selfLeave.body.remainingMemberIds).not.toContain(userC.user._id);

    // Admin A leaves -> admin promotes to remaining member
    const adminLeave = await request(app)
      .delete(`/api/conversations/${groupId}/members/${userA.user._id}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(adminLeave.status).toBe(200);
    expect(adminLeave.body.deleted).toBe(false);
    expect(adminLeave.body.conversation.admin).toBeTruthy();
  });

  it('uploads a valid image via Multer + Cloudinary, broadcasts live, and rejects invalid/failed uploads', async () => {
    const grp = await request(app)
      .post('/api/conversations/group')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        name: 'Media Room',
        memberIds: [userB.user._id, userC.user._id],
      });
    const groupId = grp.body.conversation._id;

    // Mock Cloudinary client
    vi.spyOn(cloudinaryConfig, 'getCloudinaryClient').mockReturnValue({
      uploader: {
        upload_stream: (_opts, cb) => ({
          end: () =>
            cb(null, {
              secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/sample.png',
              public_id: 'neochat/messages/sample',
              width: 640,
              height: 480,
              format: 'png',
            }),
        }),
      },
    });

    const sockB = await connectClient(userB.token);
    await new Promise((res) => sockB.emit('conversation:join', { conversationId: groupId }, res));

    const receivedPromise = new Promise((resolve) => {
      sockB.once('message:new', (data) => resolve(data.message));
    });

    const uploadRes = await request(app)
      .post(`/api/conversations/${groupId}/messages/image`)
      .set('Authorization', `Bearer ${userA.token}`)
      .field('text', 'Check this out')
      .attach('image', VALID_PNG, { filename: 'photo.png', contentType: 'image/png' });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.message.image.url).toContain('res.cloudinary.com');
    const liveMsg = await receivedPromise;
    expect(liveMsg._id).toBe(uploadRes.body.message._id);
    sockB.disconnect();

    // Non-member D rejected
    const nonMemberUpload = await request(app)
      .post(`/api/conversations/${groupId}/messages/image`)
      .set('Authorization', `Bearer ${userD.token}`)
      .attach('image', VALID_PNG, { filename: 'photo.png', contentType: 'image/png' });
    expect(nonMemberUpload.status).toBe(403);

    // Spoofed signature rejected
    const spoofed = await request(app)
      .post(`/api/conversations/${groupId}/messages/image`)
      .set('Authorization', `Bearer ${userA.token}`)
      .attach('image', Buffer.from('not-actually-an-image-bytes'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(spoofed.status).toBe(400);

    // Cloudinary failure does not persist false message
    vi.spyOn(cloudinaryConfig, 'getCloudinaryClient').mockReturnValue({
      uploader: {
        upload_stream: (_opts, cb) => ({
          end: () => cb(new Error('Cloudinary timeout'), null),
        }),
      },
    });

    const beforeCount = await Message.countDocuments({ conversation: groupId });
    const failUpload = await request(app)
      .post(`/api/conversations/${groupId}/messages/image`)
      .set('Authorization', `Bearer ${userA.token}`)
      .attach('image', VALID_PNG, { filename: 'photo.png', contentType: 'image/png' });
    expect(failUpload.status).toBe(502);
    const afterCount = await Message.countDocuments({ conversation: groupId });
    expect(afterCount).toBe(beforeCount);

    // Oversized caption (>2000 chars) rejected BEFORE Cloudinary upload is called
    const uploadSpy = vi.fn();
    vi.spyOn(cloudinaryConfig, 'getCloudinaryClient').mockReturnValue({
      uploader: { upload_stream: uploadSpy },
    });
    const longCaption = await request(app)
      .post(`/api/conversations/${groupId}/messages/image`)
      .set('Authorization', `Bearer ${userA.token}`)
      .field('text', 'a'.repeat(2001))
      .attach('image', VALID_PNG, { filename: 'photo.png', contentType: 'image/png' });
    expect(longCaption.status).toBe(400);
    expect(uploadSpy).not.toHaveBeenCalled();

    // Unconfigured Cloudinary returns 503 without persisting message
    vi.spyOn(cloudinaryConfig, 'getCloudinaryClient').mockReturnValue(null);
    const unconfigured = await request(app)
      .post(`/api/conversations/${groupId}/messages/image`)
      .set('Authorization', `Bearer ${userA.token}`)
      .attach('image', VALID_PNG, { filename: 'photo.png', contentType: 'image/png' });
    expect(unconfigured.status).toBe(503);
  });
});
