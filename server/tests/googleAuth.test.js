const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');

const mockVerifyIdToken = jest.fn();

jest.mock('google-auth-library', () => ({
  OAuth2Client: jest.fn(() => ({
    verifyIdToken: mockVerifyIdToken,
  })),
}));

jest.mock('../src/models/User', () => ({
  findOne: jest.fn(),
  create: jest.fn(),
  findById: jest.fn(),
}));

const User = require('../src/models/User');
const authRoutes = require('../src/routes/auth');
const errorHandler = require('../src/middleware/errorHandler');

const buildApp = () => {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use(errorHandler);
  return app;
};

describe('Google Auth & Password Integration', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = {
      ...originalEnv,
      JWT_SECRET: 'test_jwt_secret',
      JWT_EXPIRES_IN: '1d',
      GOOGLE_CLIENT_ID: 'test-google-client-id.apps.googleusercontent.com',
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  test('POST /api/auth/google returns 400 if credential is missing', async () => {
    const app = buildApp();
    const res = await request(app).post('/api/auth/google').send({});
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/credential/i);
  });

  test('POST /api/auth/google returns 500 if GOOGLE_CLIENT_ID is missing', async () => {
    process.env.GOOGLE_CLIENT_ID = '';
    const app = buildApp();
    const res = await request(app).post('/api/auth/google').send({ credential: 'abc' });
    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/auth/google returns 401 when Google verification fails', async () => {
    mockVerifyIdToken.mockRejectedValueOnce(new Error('Invalid token'));
    const app = buildApp();
    const res = await request(app).post('/api/auth/google').send({ credential: 'bad-token' });
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/auth/google returns 400 when Google email is unverified', async () => {
    mockVerifyIdToken.mockResolvedValueOnce({
      getPayload: () => ({
        sub: 'google-123',
        email: 'user@example.com',
        email_verified: false,
      }),
    });
    const app = buildApp();
    const res = await request(app).post('/api/auth/google').send({ credential: 'token' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not verified/i);
  });

  test('POST /api/auth/google creates a new customer account when user does not exist', async () => {
    mockVerifyIdToken.mockResolvedValueOnce({
      getPayload: () => ({
        sub: 'google-123',
        email: 'NewUser@Example.com',
        email_verified: true,
        name: 'New User',
        picture: 'https://lh3.googleusercontent.com/avatar.jpg',
      }),
    });
    User.findOne.mockResolvedValueOnce(null);

    const createdUser = {
      _id: 'user-id-1',
      email: 'newuser@example.com',
      googleId: 'google-123',
      authProvider: 'google',
      fullName: 'New User',
      avatarUrl: 'https://lh3.googleusercontent.com/avatar.jpg',
      role: 'customer',
      toSafeObject: () => ({
        _id: 'user-id-1',
        email: 'newuser@example.com',
        googleId: 'google-123',
        authProvider: 'google',
        hasPassword: false,
        fullName: 'New User',
        avatarUrl: 'https://lh3.googleusercontent.com/avatar.jpg',
        role: 'customer',
      }),
    };
    User.create.mockResolvedValueOnce(createdUser);

    const app = buildApp();
    const res = await request(app).post('/api/auth/google').send({ credential: 'valid-token' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeTruthy();
    expect(jwt.verify(res.body.token, 'test_jwt_secret').id).toBe('user-id-1');
    expect(res.body.user.hasPassword).toBe(false);
    expect(User.create).toHaveBeenCalledWith({
      email: 'newuser@example.com',
      googleId: 'google-123',
      authProvider: 'google',
      fullName: 'New User',
      avatarUrl: 'https://lh3.googleusercontent.com/avatar.jpg',
      role: 'customer',
    });
  });

  test('POST /api/auth/google links existing local user by email', async () => {
    mockVerifyIdToken.mockResolvedValueOnce({
      getPayload: () => ({
        sub: 'google-999',
        email: 'existing@example.com',
        email_verified: true,
        name: 'Existing User',
        picture: 'https://lh3.googleusercontent.com/p.jpg',
      }),
    });

    const saveMock = jest.fn().mockResolvedValue(true);
    const existingUser = {
      _id: 'user-id-2',
      email: 'existing@example.com',
      password: 'hashed-password',
      authProvider: 'local',
      isBlocked: false,
      save: saveMock,
      toSafeObject: () => ({
        _id: 'user-id-2',
        email: 'existing@example.com',
        googleId: 'google-999',
        authProvider: 'both',
        hasPassword: true,
      }),
    };
    User.findOne.mockResolvedValueOnce(existingUser);

    const app = buildApp();
    const res = await request(app).post('/api/auth/google').send({ credential: 'valid-token' });

    expect(res.status).toBe(200);
    expect(existingUser.googleId).toBe('google-999');
    expect(existingUser.authProvider).toBe('both');
    expect(saveMock).toHaveBeenCalled();
    expect(res.body.user.authProvider).toBe('both');
  });

  test('POST /api/auth/google blocks disabled users with 403', async () => {
    mockVerifyIdToken.mockResolvedValueOnce({
      getPayload: () => ({
        sub: 'google-blocked',
        email: 'blocked@example.com',
        email_verified: true,
      }),
    });
    User.findOne.mockResolvedValueOnce({
      _id: 'user-id-3',
      isBlocked: true,
    });

    const app = buildApp();
    const res = await request(app).post('/api/auth/google').send({ credential: 'valid-token' });
    expect(res.status).toBe(403);
  });

  test('POST /api/auth/login explains Google Sign-In for passwordless Google users', async () => {
    User.findOne.mockResolvedValueOnce({
      _id: 'user-id-4',
      email: 'gonly@example.com',
      password: null,
      comparePassword: jest.fn(),
    });

    const app = buildApp();
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'gonly@example.com', password: 'secret' });

    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/Google Sign-In/i);
  });

  test('PUT /api/auth/change-password allows Google-only user to set initial password', async () => {
    const token = jwt.sign({ id: 'user-id-5' }, 'test_jwt_secret');
    const saveMock = jest.fn().mockResolvedValue(true);

    const protectUser = {
      _id: 'user-id-5',
      email: 'gonly@example.com',
      isBlocked: false,
    };
    User.findById.mockImplementationOnce(() => ({
      select: jest.fn().mockResolvedValueOnce(protectUser),
    }));

    const fullUser = {
      _id: 'user-id-5',
      googleId: 'google-555',
      password: null,
      authProvider: 'google',
      save: saveMock,
      toSafeObject: () => ({
        _id: 'user-id-5',
        googleId: 'google-555',
        authProvider: 'both',
        hasPassword: true,
      }),
    };
    User.findById.mockResolvedValueOnce(fullUser);

    const app = buildApp();
    const res = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ newPassword: 'newpassword123' });

    expect(res.status).toBe(200);
    expect(fullUser.password).toBe('newpassword123');
    expect(fullUser.authProvider).toBe('both');
    expect(saveMock).toHaveBeenCalled();
    expect(res.body.user.hasPassword).toBe(true);
  });
});
