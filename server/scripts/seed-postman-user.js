import 'dotenv/config';

import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';

import { User } from '../src/models/user.model.js';
import { hashPassword } from '../src/utils/hash.js';

const TEST_EMAIL = 'postman-seo-test@example.test';
const TEST_NAME = 'Local Postman SEO Tester';

async function seedPostmanUser() {
    if (process.env.NODE_ENV !== 'development') {
        throw new Error('The Postman test user can only be created in development.');
    }

    if (!process.env.MONGO_URI) {
        throw new Error('MONGO_URI must be configured before creating the test user.');
    }

    const mongoHost = new URL(process.env.MONGO_URI).hostname;
    const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

    if (!localHosts.has(mongoHost)) {
        throw new Error('The Postman test user can only be created in a local MongoDB.');
    }

    const password = randomBytes(32).toString('hex');
    const passwordHash = await hashPassword(password);

    await mongoose.connect(process.env.MONGO_URI);

    try {
        let user = await User.findOne({ email: TEST_EMAIL });

        if (!user) {
            user = new User({ email: TEST_EMAIL });
        }

        user.name = TEST_NAME;
        user.password = passwordHash;
        user.role = 'user';
        user.isEmailVerified = true;
        user.twoFactorEnabled = false;
        user.twoFactorSecret = undefined;
        user.tokenVersion += 1;
        await user.save();

        console.log(JSON.stringify({
            message: 'Local verified Postman test user is ready.',
            email: TEST_EMAIL,
            password
        }, null, 2));
    } finally {
        await mongoose.disconnect();
    }
}

seedPostmanUser().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
