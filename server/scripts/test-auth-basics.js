import assert from 'node:assert/strict';

import {
    loginSchema,
    registerSchema
} from '../src/controllers/auth/auth.schema.js';
import {
    checkPassword,
    hashPassword
} from '../src/utils/hash.js';

async function runTests() {
    const registration = registerSchema.safeParse({
        name: 'Visibility User',
        email: 'user@example.com',
        password: 'a-strong-password'
    });

    assert.equal(registration.success, true);
    assert.equal(
        loginSchema.safeParse({
            email: 'user@example.com',
            password: 'a-strong-password'
        }).success,
        true
    );
    assert.equal(
        registerSchema.safeParse({
            name: 'ab',
            email: 'not-an-email',
            password: 'short'
        }).success,
        false
    );

    const passwordHash = await hashPassword('a-strong-password');

    assert.notEqual(passwordHash, 'a-strong-password');
    assert.equal(await checkPassword('a-strong-password', passwordHash), true);
    assert.equal(await checkPassword('wrong-password', passwordHash), false);

    console.log('Authentication schema and password hashing tests passed.');
}

runTests().catch(error => {
    console.error('\nTEST FAILED:', error.message);
    process.exitCode = 1;
});
