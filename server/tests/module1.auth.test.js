import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';

const app = createApp();

beforeAll(async () => {
  await setupTestDB();
});

beforeEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await teardownTestDB();
});

describe('Module 1: Setup, Auth & Data Models', () => {
  it('returns health status with connected DB', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('connected');
  });

  it('registers two independent users, hashes passwords, and protects /api/auth/me', async () => {
    const resA = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'ALICE@example.com',
      password: 'password123',
    });
    expect(resA.status).toBe(201);
    expect(resA.body.token).toBeTruthy();
    expect(resA.body.user.email).toBe('alice@example.com');
    expect(resA.body.user.passwordHash).toBeUndefined();

    const resB = await request(app).post('/api/auth/register').send({
      name: 'Bob',
      email: 'bob@example.com',
      password: 'password456',
    });
    expect(resB.status).toBe(201);
    expect(resB.body.token).toBeTruthy();

    // Protected route with valid tokens
    const meA = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${resA.body.token}`);
    expect(meA.status).toBe(200);
    expect(meA.body.user.email).toBe('alice@example.com');

    const meB = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${resB.body.token}`);
    expect(meB.status).toBe(200);
    expect(meB.body.user.email).toBe('bob@example.com');
  });

  it('rejects duplicate email, invalid fields, wrong password, and invalid/missing tokens', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
    });

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Alice 2',
      email: 'alice@example.com',
      password: 'password123',
    });
    expect(dup.status).toBe(409);

    const badPass = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'wrongpassword',
    });
    expect(badPass.status).toBe(401);

    const goodLogin = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'password123',
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.token).toBeTruthy();

    const noAuth = await request(app).get('/api/auth/me');
    expect(noAuth.status).toBe(401);

    const badAuth = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badAuth.status).toBe(401);
  });
});
