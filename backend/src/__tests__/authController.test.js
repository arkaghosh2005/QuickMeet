import { describe, it, expect, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { User } from '../models/userModel.js';

// Unit-test the generateToken helper logic (same as authController's internal helper)
// and the OAuth user creation/linking behaviour at the model level.

describe('Auth — Token Generation', () => {
    it('should generate a valid JWT with user payload', () => {
        const fakeUser = { _id: '507f1f77bcf86cd799439011', email: 'auth@test.com', name: 'Auth User' };
        const token = jwt.sign(
            { id: fakeUser._id, email: fakeUser.email, name: fakeUser.name },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        expect(decoded.email).toBe('auth@test.com');
        expect(decoded.name).toBe('Auth User');
        expect(decoded.id).toBe('507f1f77bcf86cd799439011');
    });

    it('token should expire in 7 days', () => {
        const token = jwt.sign({ id: '1' }, process.env.JWT_SECRET, { expiresIn: '7d' });
        const decoded = jwt.decode(token);
        const diff = decoded.exp - decoded.iat;
        expect(diff).toBe(7 * 24 * 60 * 60); // 604800 seconds
    });
});

describe('Auth — OAuth User Model', () => {
    it('should create a Google OAuth user without password', async () => {
        const user = await User.create({
            name: 'Google User',
            email: 'guser@gmail.com',
            googleId: 'google-id-123',
            authProvider: 'google',
        });

        expect(user.password).toBeUndefined();
        expect(user.googleId).toBe('google-id-123');
        expect(user.authProvider).toBe('google');
    });

    it('should create a Microsoft OAuth user without password', async () => {
        const user = await User.create({
            name: 'MS User',
            email: 'msuser@outlook.com',
            microsoftId: 'ms-id-456',
            authProvider: 'microsoft',
        });

        expect(user.password).toBeUndefined();
        expect(user.microsoftId).toBe('ms-id-456');
        expect(user.authProvider).toBe('microsoft');
    });

    it('should link Google ID to existing local user', async () => {
        // Create local user first
        const user = await User.create({
            name: 'Local User',
            email: 'link@test.com',
            password: 'hashedpassword',
            authProvider: 'local',
        });

        // Simulate OAuth account linking
        user.googleId = 'google-link-789';
        user.authProvider = 'google';
        await user.save();

        const updated = await User.findById(user._id);
        expect(updated.googleId).toBe('google-link-789');
        expect(updated.authProvider).toBe('google');
        expect(updated.password).toBe('hashedpassword'); // password preserved
    });

    it('should default authProvider to local', async () => {
        const user = await User.create({
            name: 'Default User',
            email: 'default@test.com',
            password: 'hashedpassword',
        });

        expect(user.authProvider).toBe('local');
    });

    it('should reject invalid authProvider values', async () => {
        await expect(
            User.create({
                name: 'Bad Auth',
                email: 'bad@test.com',
                password: 'hashedpassword',
                authProvider: 'facebook', // not in enum
            })
        ).rejects.toThrow();
    });

    it('should enforce unique email constraint', async () => {
        await User.create({ name: 'First User', email: 'unique@test.com', password: 'hash1' });

        await expect(
            User.create({ name: 'Second User', email: 'unique@test.com', password: 'hash2' })
        ).rejects.toThrow();
    });
});
