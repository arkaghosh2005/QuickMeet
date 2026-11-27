import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { User } from '../models/userModel.js';
import { Meeting } from '../models/meetingModel.js';

// --- Minimal Express app wired to the real routes ---
// We import the router to test the full request pipeline (validators + controllers).
import userRoutes from '../routes/users.routes.js';

const app = express();
app.use(express.json());
app.use('/v1/users', userRoutes);

// Helper: generate a valid JWT for a user
const tokenFor = (user) =>
    jwt.sign(
        { id: user._id, email: user.email, name: user.name },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
    );

// Helper: seed a local user and return { user, token }
const seedLocalUser = async (overrides = {}) => {
    const hashedPw = await bcrypt.hash('Test@1234', 10);
    const user = await User.create({
        name: 'Test User',
        email: 'test@example.com',
        password: hashedPw,
        authProvider: 'local',
        ...overrides,
    });
    return { user, token: tokenFor(user) };
};

// Helper: seed an OAuth user (no password)
const seedOAuthUser = async (provider = 'google') => {
    const user = await User.create({
        name: 'OAuth User',
        email: 'oauth@example.com',
        [`${provider}Id`]: `${provider}-id-12345`,
        authProvider: provider,
    });
    return { user, token: tokenFor(user) };
};

// ─── SIGNUP ──────────────────────────────────────────────
describe('POST /v1/users/signup', () => {
    it('should create a new user and return a token', async () => {
        const res = await request(app)
            .post('/v1/users/signup')
            .send({ name: 'John Doe', email: 'john@example.com', password: 'Test@1234' });

        expect(res.status).toBe(201);
        expect(res.body.token).toBeDefined();
        expect(res.body.user.email).toBe('john@example.com');
        expect(res.body.user.authProvider).toBe('local');
    });

    it('should reject duplicate emails', async () => {
        await seedLocalUser({ email: 'dup@example.com' });

        const res = await request(app)
            .post('/v1/users/signup')
            .send({ name: 'Other User', email: 'dup@example.com', password: 'Test@1234' });

        expect(res.status).toBe(409);
    });

    it('should reject weak passwords', async () => {
        const res = await request(app)
            .post('/v1/users/signup')
            .send({ name: 'Weak Pass', email: 'weak@example.com', password: 'short' });

        expect(res.status).toBe(400);
    });

    it('should reject missing name', async () => {
        const res = await request(app)
            .post('/v1/users/signup')
            .send({ email: 'no@name.com', password: 'Test@1234' });

        expect(res.status).toBe(400);
    });

    it('should reject single-word name (no last name)', async () => {
        const res = await request(app)
            .post('/v1/users/signup')
            .send({ name: 'John', email: 'john2@example.com', password: 'Test@1234' });

        expect(res.status).toBe(400);
    });
});

// ─── LOGIN ───────────────────────────────────────────────
describe('POST /v1/users/login', () => {
    beforeEach(async () => {
        await seedLocalUser();
    });

    it('should login with correct credentials', async () => {
        const res = await request(app)
            .post('/v1/users/login')
            .send({ email: 'test@example.com', password: 'Test@1234' });

        expect(res.status).toBe(200);
        expect(res.body.token).toBeDefined();
        expect(res.body.user.email).toBe('test@example.com');
        expect(res.body.user.authProvider).toBe('local');
    });

    it('should reject wrong password', async () => {
        const res = await request(app)
            .post('/v1/users/login')
            .send({ email: 'test@example.com', password: 'WrongPass1!' });

        expect(res.status).toBe(401);
    });

    it('should reject non-existent user', async () => {
        const res = await request(app)
            .post('/v1/users/login')
            .send({ email: 'nobody@example.com', password: 'Test@1234' });

        expect(res.status).toBe(404);
    });

    it('should reject missing fields', async () => {
        const res = await request(app)
            .post('/v1/users/login')
            .send({ email: 'test@example.com' });

        expect(res.status).toBe(400);
    });
});

// ─── UPDATE PROFILE ──────────────────────────────────────
describe('PUT /v1/users/profile', () => {
    it('should update name for local user with correct password', async () => {
        const { token } = await seedLocalUser();

        const res = await request(app)
            .put('/v1/users/profile')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'Updated Name', email: 'test@example.com', currentPassword: 'Test@1234' });

        expect(res.status).toBe(200);
        expect(res.body.user.name).toBe('Updated Name');
    });

    it('should reject local user update with wrong password', async () => {
        const { token } = await seedLocalUser();

        const res = await request(app)
            .put('/v1/users/profile')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'New Name', email: 'test@example.com', currentPassword: 'WrongPass1!' });

        expect(res.status).toBe(401);
    });

    it('should allow OAuth user to update name without password', async () => {
        const { token } = await seedOAuthUser();

        const res = await request(app)
            .put('/v1/users/profile')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'New OAuth Name', email: 'oauth@example.com' });

        expect(res.status).toBe(200);
        expect(res.body.user.name).toBe('New OAuth Name');
    });

    it('should block OAuth user from changing email', async () => {
        const { token } = await seedOAuthUser();

        const res = await request(app)
            .put('/v1/users/profile')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'OAuth User', email: 'newemail@example.com' });

        expect(res.status).toBe(400);
    });

    it('should block OAuth user from setting a password', async () => {
        const { token } = await seedOAuthUser();

        const res = await request(app)
            .put('/v1/users/profile')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'OAuth User', email: 'oauth@example.com', newPassword: 'NewPass@123' });

        expect(res.status).toBe(400);
    });

    it('should reject unauthenticated requests', async () => {
        const res = await request(app)
            .put('/v1/users/profile')
            .send({ name: 'No Auth', email: 'x@x.com', currentPassword: '123' });

        expect(res.status).toBe(401);
    });
});

// ─── VERIFY PASSWORD ─────────────────────────────────────
describe('POST /v1/users/verify-password', () => {
    it('should verify correct password for local user', async () => {
        const { token } = await seedLocalUser();

        const res = await request(app)
            .post('/v1/users/verify-password')
            .set('Authorization', `Bearer ${token}`)
            .send({ password: 'Test@1234' });

        expect(res.status).toBe(200);
    });

    it('should reject wrong password for local user', async () => {
        const { token } = await seedLocalUser();

        const res = await request(app)
            .post('/v1/users/verify-password')
            .set('Authorization', `Bearer ${token}`)
            .send({ password: 'WrongPass1!' });

        expect(res.status).toBe(401);
    });

    it('should auto-verify OAuth user (no password)', async () => {
        const { token } = await seedOAuthUser();

        const res = await request(app)
            .post('/v1/users/verify-password')
            .set('Authorization', `Bearer ${token}`)
            .send({});

        expect(res.status).toBe(200);
    });
});

// ─── DELETE ACCOUNT ──────────────────────────────────────
describe('DELETE /v1/users/account', () => {
    it('should delete local user account with correct password', async () => {
        const { token } = await seedLocalUser();

        const res = await request(app)
            .delete('/v1/users/account')
            .set('Authorization', `Bearer ${token}`)
            .send({ password: 'Test@1234' });

        expect(res.status).toBe(200);
        expect(res.body.message).toContain('deleted');

        // Confirm user removed from DB
        const user = await User.findOne({ email: 'test@example.com' });
        expect(user).toBeNull();
    });

    it('should reject local user delete with wrong password', async () => {
        const { token } = await seedLocalUser();

        const res = await request(app)
            .delete('/v1/users/account')
            .set('Authorization', `Bearer ${token}`)
            .send({ password: 'WrongPass1!' });

        expect(res.status).toBe(401);
    });

    it('should delete OAuth user account without password', async () => {
        const { token } = await seedOAuthUser();

        const res = await request(app)
            .delete('/v1/users/account')
            .set('Authorization', `Bearer ${token}`)
            .send({});

        expect(res.status).toBe(200);

        const user = await User.findOne({ email: 'oauth@example.com' });
        expect(user).toBeNull();
    });

    it('should also delete meeting history when account is deleted', async () => {
        const { user, token } = await seedLocalUser();

        // Seed some meetings
        await Meeting.create([
            { user_id: user.email, meetingCode: 'ABC-1234-DEF', date: new Date() },
            { user_id: user.email, meetingCode: 'GHI-5678-JKL', date: new Date() },
        ]);

        await request(app)
            .delete('/v1/users/account')
            .set('Authorization', `Bearer ${token}`)
            .send({ password: 'Test@1234' });

        const meetings = await Meeting.find({ user_id: user.email });
        expect(meetings).toHaveLength(0);
    });
});

// ─── MEETING HISTORY ─────────────────────────────────────
describe('Meeting History (GET/POST/DELETE /v1/users/history)', () => {
    it('should return empty history for new user', async () => {
        const { token } = await seedLocalUser();

        const res = await request(app)
            .get('/v1/users/history')
            .set('Authorization', `Bearer ${token}`);

        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
    });

    it('should add a meeting to history', async () => {
        const { token } = await seedLocalUser();

        const res = await request(app)
            .post('/v1/users/history')
            .set('Authorization', `Bearer ${token}`)
            .send({ meeting_code: 'ABC-1234-DEF' });

        expect(res.status).toBe(201);
    });

    it('should return meetings in history', async () => {
        const { user, token } = await seedLocalUser();

        await Meeting.create({ user_id: user.email, meetingCode: 'XYZ-9999-ABC', date: new Date() });

        const res = await request(app)
            .get('/v1/users/history')
            .set('Authorization', `Bearer ${token}`);

        expect(res.status).toBe(200);
        expect(res.body).toHaveLength(1);
        expect(res.body[0].meetingCode).toBe('XYZ-9999-ABC');
    });

    it('should upsert (not duplicate) if same meeting code is added again', async () => {
        const { token } = await seedLocalUser();

        await request(app)
            .post('/v1/users/history')
            .set('Authorization', `Bearer ${token}`)
            .send({ meeting_code: 'ABC-1234-DEF' });

        await request(app)
            .post('/v1/users/history')
            .set('Authorization', `Bearer ${token}`)
            .send({ meeting_code: 'ABC-1234-DEF' });

        const meetings = await Meeting.find({ meetingCode: 'ABC-1234-DEF' });
        expect(meetings).toHaveLength(1);
    });

    it('should delete a meeting from history', async () => {
        const { user, token } = await seedLocalUser();
        const meeting = await Meeting.create({ user_id: user.email, meetingCode: 'DEL-1234-TST', date: new Date() });

        const res = await request(app)
            .delete('/v1/users/history')
            .set('Authorization', `Bearer ${token}`)
            .send({ meeting_id: meeting._id.toString() });

        expect(res.status).toBe(200);
    });

    it('should return 404 when deleting non-existent meeting', async () => {
        const { token } = await seedLocalUser();

        const res = await request(app)
            .delete('/v1/users/history')
            .set('Authorization', `Bearer ${token}`)
            .send({ meeting_id: '507f1f77bcf86cd799439011' });

        expect(res.status).toBe(404);
    });

    it('should reject invalid meeting code format', async () => {
        const { token } = await seedLocalUser();

        const res = await request(app)
            .post('/v1/users/history')
            .set('Authorization', `Bearer ${token}`)
            .send({ meeting_code: 'invalid-code' });

        expect(res.status).toBe(400);
    });
});
