import assert from 'node:assert/strict';

import {
    createWebsiteSchema,
    normalizeWebsiteUrl
} from '../src/controllers/website/website.schema.js';

function runTests() {
    assert.equal(
        normalizeWebsiteUrl(' example.com/path#section '),
        'https://example.com/path'
    );
    assert.equal(
        normalizeWebsiteUrl('http://example.com'),
        'http://example.com/'
    );

    assert.equal(
        createWebsiteSchema.safeParse({
            name: 'My website',
            url: 'https://example.com'
        }).success,
        true
    );

    for (const url of [
        'ftp://example.com',
        'https://user:pass@example.com',
        'http://example.com:8080'
    ]) {
        assert.equal(
            createWebsiteSchema.safeParse({
                name: 'My website',
                url
            }).success,
            false
        );
    }

    console.log('Website input validation tests passed.');
}

try {
    runTests();
} catch (error) {
    console.error('\nTEST FAILED:', error.message);
    process.exitCode = 1;
}
