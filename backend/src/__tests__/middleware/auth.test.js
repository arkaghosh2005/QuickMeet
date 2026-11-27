import { describe, it, expect, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import authMiddleware from '../../middleware/auth.js';

// Helper to create mock req/res/next
const mockReqResNext = (headers = {}) => {
    const req = { headers };
    const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis(),
    };
    const next = vi.fn();
    return { req, res, next };
};

describe('Auth Middleware', () => {
    it('should reject requests with no Authorization header', () => {
        const { req, res, next } = mockReqResNext({});

        authMiddleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({
            message: 'Authentication required. Please login.',
        });
        expect(next).not.toHaveBeenCalled();
    });

    it('should reject requests with malformed Authorization header', () => {
        const { req, res, next } = mockReqResNext({
            authorization: 'Basic sometoken',
        });

        authMiddleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it('should reject requests with invalid JWT', () => {
        const { req, res, next } = mockReqResNext({
            authorization: 'Bearer invalid.token.here',
        });

        authMiddleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({
            message: 'Invalid or expired token. Please login again.',
        });
        expect(next).not.toHaveBeenCalled();
    });

    it('should reject expired tokens', () => {
        const expiredToken = jwt.sign(
            { id: '123', email: 'test@test.com', name: 'Test User' },
            process.env.JWT_SECRET,
            { expiresIn: '-1s' }
        );

        const { req, res, next } = mockReqResNext({
            authorization: `Bearer ${expiredToken}`,
        });

        authMiddleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it('should allow requests with valid JWT and attach user to req', () => {
        const payload = { id: '123', email: 'test@test.com', name: 'Test User' };
        const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });

        const { req, res, next } = mockReqResNext({
            authorization: `Bearer ${token}`,
        });

        authMiddleware(req, res, next);

        expect(next).toHaveBeenCalled();
        expect(req.user).toBeDefined();
        expect(req.user.email).toBe('test@test.com');
        expect(req.user.name).toBe('Test User');
    });
});
