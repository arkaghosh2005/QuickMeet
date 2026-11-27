import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { beforeAll, afterAll, afterEach } from 'vitest';

let mongoServer;

beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const uri = mongoServer.getUri();

    // Set environment variables for tests
    process.env.MONGO_URL = uri;
    process.env.JWT_SECRET = 'test-jwt-secret-key-for-vitest';
    process.env.CLIENT_URL = 'http://localhost:5173';
    process.env.PORT = '0';
    process.env.NODE_ENV = 'test';

    await mongoose.connect(uri);
});

afterEach(async () => {
    // Clean all collections between tests
    const collections = mongoose.connection.collections;
    for (const key in collections) {
        await collections[key].deleteMany({});
    }
});

afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
        await mongoServer.stop();
    }
});
