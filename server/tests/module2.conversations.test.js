import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';

const app = createApp();

let userA, userB, userC;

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
  userC = await registerUser('Charlie', 'charlie@example.com');
});

afterAll(async () => {
  await teardownTestDB();
});

describe('Module 2: Conversations & REST Messaging', () => {
  it('searches users excluding self and rejects unauthenticated search', async () => {
    const unauth = await request(app).get('/api/users?q=bob');
    expect(unauth.status).toBe(401);

    const search = await request(app)
      .get('/api/users?q=bob')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(search.status).toBe(200);
    expect(search.body.users).toHaveLength(1);
    expect(search.body.users[0].email).toBe('bob@example.com');
    expect(search.body.users[0].passwordHash).toBeUndefined();

    const allOthers = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(allOthers.status).toBe(200);
    expect(allOthers.body.users.map((u) => u.email)).toEqual(['bob@example.com', 'charlie@example.com']);
  });

  it('find-or-create 1:1 conversation reuses existing and avoids duplicates under concurrency', async () => {
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/conversations/direct')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ targetUserId: userB.user._id }),
      request(app)
        .post('/api/conversations/direct')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ targetUserId: userB.user._id }),
    ]);

    expect([200, 201]).toContain(r1.status);
    expect([200, 201]).toContain(r2.status);
    expect(r1.body.conversation._id).toBe(r2.body.conversation._id);

    const reverse = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ targetUserId: userA.user._id });
    expect(reverse.status).toBe(200);
    expect(reverse.body.conversation._id).toBe(r1.body.conversation._id);

    // Non-member C cannot access A-B conversation
    const forbidden = await request(app)
      .get(`/api/conversations/${r1.body.conversation._id}`)
      .set('Authorization', `Bearer ${userC.token}`);
    expect(forbidden.status).toBe(403);
  });

  it('sends 5 messages, loads paginated history in chronological order, and blocks non-members', async () => {
    const dm = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ targetUserId: userB.user._id });
    const convId = dm.body.conversation._id;

    for (let i = 1; i <= 5; i += 1) {
      const sent = await request(app)
        .post(`/api/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ text: `Message ${i}` });
      expect(sent.status).toBe(201);
      expect(sent.body.message.text).toBe(`Message ${i}`);
    }

    // Non-member C cannot send or read
    const cSend = await request(app)
      .post(`/api/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${userC.token}`)
      .send({ text: 'Intruder' });
    expect(cSend.status).toBe(403);

    const cRead = await request(app)
      .get(`/api/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${userC.token}`);
    expect(cRead.status).toBe(403);

    // Page 1 (latest 2)
    const page1 = await request(app)
      .get(`/api/conversations/${convId}/messages?limit=2`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.messages.map((m) => m.text)).toEqual(['Message 4', 'Message 5']);
    expect(page1.body.hasMore).toBe(true);
    expect(page1.body.nextCursor).toBeTruthy();

    // Page 2 (older 2)
    const page2 = await request(app)
      .get(`/api/conversations/${convId}/messages?limit=2&before=${encodeURIComponent(page1.body.nextCursor)}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(page2.status).toBe(200);
    expect(page2.body.messages.map((m) => m.text)).toEqual(['Message 2', 'Message 3']);
    expect(page2.body.hasMore).toBe(true);

    // Page 3 (oldest 1)
    const page3 = await request(app)
      .get(`/api/conversations/${convId}/messages?limit=2&before=${encodeURIComponent(page2.body.nextCursor)}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(page3.status).toBe(200);
    expect(page3.body.messages.map((m) => m.text)).toEqual(['Message 1']);
    expect(page3.body.hasMore).toBe(false);
    expect(page3.body.nextCursor).toBeNull();
  });
});
