import assert from 'node:assert/strict';

import { parseHtml } from '../src/services/seo/html-parser.service.js';

import { analyzeMetadata } from '../src/services/seo/metadata-audit.service.js';

function runTests() {
    console.log('\nVisibilityIQ Metadata Analyzer Tests\n');

    // Test 1: Complete metadata
    console.log('Test 1: Complete metadata');

    const goodHtml = `
        <html>
            <head>
                <title>VisibilityIQ - Website SEO Analysis Platform</title>
                <meta name="description"
                    content="Analyze your website SEO performance with VisibilityIQ. Discover technical issues, improve your metadata and optimize your website for better search visibility.">
                <link rel="canonical" href="https://example.com/page">
                <meta name="robots" content="index, follow">
            </head>
        </html>
    `;

    let results = analyzeMetadata(
        parseHtml(goodHtml),
        'https://example.com/page'
    );

    assert.equal(results.length, 4);
    assert.ok(results.every(item => item.status === 'passed'));

    console.log('PASS: Complete metadata detected.');

    // Test 2: Missing metadata
    console.log('\nTest 2: Missing metadata');

    const missingHtml = `
        <html>
            <head></head>
            <body><h1>Test Page</h1></body>
        </html>
    `;

    results = analyzeMetadata(
        parseHtml(missingHtml),
        'https://example.com'
    );

    assert.equal(results[0].status, 'failed');
    assert.equal(results[1].status, 'failed');
    assert.equal(results[2].status, 'warning');
    assert.equal(results[3].status, 'passed');

    console.log('PASS: Missing metadata detected.');

    // Test 3: Short title and description
    console.log('\nTest 3: Metadata length');

    const shortHtml = `
        <html>
            <head>
                <title>Short</title>
                <meta name="description" content="Too short.">
            </head>
        </html>
    `;

    results = analyzeMetadata(
        parseHtml(shortHtml),
        'https://example.com'
    );

    assert.equal(results[0].status, 'warning');
    assert.equal(results[1].status, 'warning');

    console.log('PASS: Short metadata detected.');

    // Test 4: Duplicate canonical tags
    console.log('\nTest 4: Duplicate canonical URLs');

    const duplicateHtml = `
        <html>
            <head>
                <link rel="canonical" href="https://example.com/a">
                <link rel="canonical" href="https://example.com/b">
            </head>
        </html>
    `;

    results = analyzeMetadata(
        parseHtml(duplicateHtml),
        'https://example.com'
    );

    assert.equal(results[2].status, 'failed');

    console.log('PASS: Duplicate canonical tags detected.');

    // Test 5: Noindex directive
    console.log('\nTest 5: Noindex directive');

    const noindexHtml = `
        <html>
            <head>
                <meta name="robots" content="noindex, nofollow">
            </head>
        </html>
    `;

    results = analyzeMetadata(
        parseHtml(noindexHtml),
        'https://example.com'
    );

    assert.equal(results[3].status, 'failed');

    console.log('PASS: Noindex directive detected.');

    // Test 6: Googlebot-specific directive
    console.log('\nTest 6: Googlebot directive');

    const googlebotHtml = `
        <html>
            <head>
                <meta name="googlebot" content="noindex">
            </head>
        </html>
    `;

    results = analyzeMetadata(
        parseHtml(googlebotHtml),
        'https://example.com'
    );

    assert.equal(results[3].status, 'failed');

    console.log('PASS: Googlebot directive detected.');

    // Test 7: Invalid canonical URL
    console.log('\nTest 7: Invalid canonical URL');

    const invalidCanonicalHtml = `
        <html>
            <head>
                <link rel="canonical" href="javascript:alert(1)">
            </head>
        </html>
    `;

    results = analyzeMetadata(
        parseHtml(invalidCanonicalHtml),
        'https://example.com'
    );

    assert.equal(results[2].status, 'failed');

    console.log('PASS: Invalid canonical URL rejected.');

    // Test 8: Invalid input
    console.log('\nTest 8: Invalid analyzer input');

    assert.throws(
        () => analyzeMetadata(null, 'https://example.com'),
        /Cheerio document/
    );

    assert.throws(
        () => analyzeMetadata(parseHtml('<html></html>'), 'invalid-url'),
        /valid page URL/
    );

    console.log('PASS: Invalid input rejected.');

    console.log('\nAll metadata analyzer tests passed!\n');
}

try {
    runTests();
} catch (error) {
    console.error('\nTEST FAILED:', error.message);
    process.exitCode = 1;
}