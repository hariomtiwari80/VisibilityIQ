
import assert from 'node:assert/strict';

import { parseHtml } from '../src/services/seo/html-parser.service.js';

import {
    analyzeSocialMetadata
} from '../src/services/seo/social-audit.service.js';

function finding(results, id) {
    const result = results.find(item => item.id === id);

    assert.ok(result, `Finding "${id}" was not returned.`);

    return result;
}

function runTests() {
    console.log('\nVisibilityIQ Social Metadata Tests\n');

    const pageUrl = 'https://example.com/article';

    // Test 1: Complete social metadata.
    console.log('Test 1: Complete social metadata');

    const completeHtml = `
        <html>
            <head>
                <meta property="og:title" content="VisibilityIQ SEO Platform">
                <meta property="og:description" content="Analyze website SEO performance.">
                <meta property="og:image" content="https://example.com/image.jpg">
                <meta property="og:url" content="https://example.com/article">
                <meta property="og:type" content="article">

                <meta name="twitter:card" content="summary_large_image">
                <meta name="twitter:title" content="VisibilityIQ SEO Platform">
                <meta name="twitter:description" content="Analyze website SEO performance.">
                <meta name="twitter:image" content="https://example.com/image.jpg">
            </head>
        </html>
    `;

    let results = analyzeSocialMetadata(
        parseHtml(completeHtml),
        pageUrl
    );

    assert.equal(results.length, 2);

    assert.equal(
        finding(results, 'open-graph').status,
        'passed'
    );

    assert.equal(
        finding(results, 'twitter-card').status,
        'passed'
    );

    console.log('PASS: Complete social metadata detected.');

    // Test 2: Missing Open Graph properties.
    console.log('\nTest 2: Missing Open Graph properties');

    const missingOgHtml = `
        <html>
            <head>
                <meta property="og:title" content="Example">
            </head>
        </html>
    `;

    results = analyzeSocialMetadata(
        parseHtml(missingOgHtml),
        pageUrl
    );

    const og = finding(results, 'open-graph');

    assert.equal(og.status, 'warning');
    assert.ok(og.details.missing.includes('image'));
    assert.ok(og.details.missing.includes('description'));

    console.log('PASS: Missing Open Graph properties detected.');

    // Test 3: Duplicate Open Graph properties.
    console.log('\nTest 3: Duplicate Open Graph properties');

    const duplicateOgHtml = `
        <html>
            <head>
                <meta property="og:title" content="First title">
                <meta property="og:title" content="Second title">
            </head>
        </html>
    `;

    results = analyzeSocialMetadata(
        parseHtml(duplicateOgHtml),
        pageUrl
    );

    assert.ok(
        finding(results, 'open-graph').details.duplicates.includes('title')
    );

    console.log('PASS: Duplicate Open Graph properties detected.');

    // Test 4: Invalid Open Graph image URL.
    console.log('\nTest 4: Invalid Open Graph image');

    const invalidOgHtml = `
        <html>
            <head>
                <meta property="og:image" content="javascript:alert(1)">
            </head>
        </html>
    `;

    results = analyzeSocialMetadata(
        parseHtml(invalidOgHtml),
        pageUrl
    );

    assert.ok(
        finding(results, 'open-graph').details.invalid.includes('image')
    );

    console.log('PASS: Invalid Open Graph image rejected.');

    // Test 5: Twitter fallback to Open Graph.
    console.log('\nTest 5: Open Graph fallback');

    const fallbackHtml = `
        <html>
            <head>
                <meta property="og:title" content="Fallback title">
                <meta property="og:description" content="Fallback description">
                <meta property="og:image" content="https://example.com/image.jpg">
                <meta name="twitter:card" content="summary_large_image">
            </head>
        </html>
    `;

    results = analyzeSocialMetadata(
        parseHtml(fallbackHtml),
        pageUrl
    );

    const twitter = finding(results, 'twitter-card');

    assert.equal(twitter.status, 'passed');
    assert.equal(twitter.details.titleSource, 'Open Graph');
    assert.equal(twitter.details.imageSource, 'Open Graph');

    console.log('PASS: Open Graph fallback recognized.');

    // Test 6: Unsupported Twitter card.
    console.log('\nTest 6: Unsupported Twitter card');

    const unsupportedCardHtml = `
        <html>
            <head>
                <meta name="twitter:card" content="unsupported_card">
                <meta name="twitter:title" content="Title">
                <meta name="twitter:description" content="Description">
                <meta name="twitter:image" content="https://example.com/image.jpg">
            </head>
        </html>
    `;

    results = analyzeSocialMetadata(
        parseHtml(unsupportedCardHtml),
        pageUrl
    );

    assert.ok(
        finding(results, 'twitter-card').details.invalid.includes('card')
    );

    console.log('PASS: Unsupported Twitter card detected.');

    // Test 7: No social metadata.
    console.log('\nTest 7: Missing social metadata');

    results = analyzeSocialMetadata(
        parseHtml('<html><head></head><body></body></html>'),
        pageUrl
    );

    assert.equal(finding(results, 'open-graph').status, 'warning');
    assert.equal(finding(results, 'twitter-card').status, 'warning');

    console.log('PASS: Missing social metadata detected.');

    // Test 8: Invalid input.
    console.log('\nTest 8: Invalid analyzer input');

    assert.throws(
        () => analyzeSocialMetadata(null, pageUrl),
        /Cheerio document/
    );

    assert.throws(
        () => analyzeSocialMetadata(parseHtml('<html></html>'), 'invalid-url'),
        /valid HTTP or HTTPS/
    );

    console.log('PASS: Invalid input rejected.');

    console.log('\nAll social metadata tests passed!\n');
}

try {
    runTests();
} catch (error) {
    console.error('\nTEST FAILED:', error.message);
    process.exitCode = 1;
}
