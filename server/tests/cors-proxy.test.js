import http from 'node:http';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { io as ioc } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { attachSocketServer } from '../src/socket/index.js';

describe('Reverse-proxy CORS & trust proxy support', () => {
  let app;
  let httpServer;
  let io;
  let baseUrl;

  beforeAll(async () => {
    app = createApp();
    httpServer = http.createServer(app);
    io = attachSocketServer(httpServer, app);
    await new Promise((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const { port } = httpServer.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    io.close();
    await new Promise((resolve) => httpServer.close(resolve));
  });

  it('allows configured CLIENT_ORIGIN', async () => {
    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('allows same-host origin forwarded by reverse proxy (any public domain/IP)', async () => {
    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'https://global-chat.example.com')
      .set('X-Forwarded-Host', 'global-chat.example.com')
      .set('X-Forwarded-For', '203.0.113.42');

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('https://global-chat.example.com');
  });

  it('blocks untrusted cross-origin requests', async () => {
    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com')
      .set('Host', 'global-chat.example.com');

    expect(res.status).toBe(403);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('handles X-Forwarded-For on rate-limited auth routes without ValidationError', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://global-chat.example.com')
      .set('X-Forwarded-Host', 'global-chat.example.com')
      .set('X-Forwarded-For', '198.51.100.77')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Email and password are required');
  });

  it('enforces same-host CORS on Socket.io handshake', async () => {
    const blockedErr = await new Promise((resolve) => {
      const socket = ioc(baseUrl, {
        transports: ['polling'],
        extraHeaders: {
          Origin: 'https://evil.example.com',
          Host: 'global-chat.example.com',
        },
        reconnection: false,
      });
      socket.on('connect_error', (err) => {
        socket.close();
        resolve(err);
      });
    });

    expect(blockedErr).toBeTruthy();

    const allowedErr = await new Promise((resolve) => {
      const socket = ioc(baseUrl, {
        transports: ['polling'],
        extraHeaders: {
          Origin: 'https://global-chat.example.com',
          'X-Forwarded-Host': 'global-chat.example.com',
        },
        reconnection: false,
      });
      socket.on('connect_error', (err) => {
        socket.close();
        resolve(err);
      });
    });

    // Allowed through CORS, rejected only by JWT auth middleware
    expect(allowedErr.message).toBe('Authentication required');
  });
});
