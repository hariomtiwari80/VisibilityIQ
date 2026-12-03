
import assert from 'node:assert/strict';

import { parseHtml } from '../src/services/seo/html-parser.service.js';

import {
    analyzeLinks,
    extractLinkInventory
} from '../src/services/seo/link-audit.service.js';

function finding(results, id) {
    const result = results.find(item => item.id === id);

    assert.ok(result, `Finding "${id}" was not returned.`);

    return result;
}

function runTests() {
    console.log('\nVisibilityIQ Link Analyzer Tests\n');

    const pageUrl = 'https://example.com/articles/seo';

    // Test 1: Link classification.
    console.log('Test 1: Link classification');

    const html = `
        <html>
            <body>
                <a href="/about">About</a>
                <a href="https://other.com/blog">External Blog</a>
                <a href="mailto:test@example.com">Email</a>
                <a href="#section">Jump to section</a>
            </body>
        </html>
    `;

    let inventory = extractLinkInventory(parseHtml(html), pageUrl);

    assert.equal(inventory.summary.totalLinks, 4);
    assert.equal(inventory.summary.internalCount, 1);
    assert.equal(inventory.summary.externalCount, 1);
    assert.equal(inventory.summary.nonWebCount, 1);
    assert.equal(inventory.summary.samePageCount, 1);

    console.log('PASS: Links classified correctly.');

    // Test 2: Missing and empty destinations.
    console.log('\nTest 2: Missing link destinations');

    const missingHtml = `
        <html>
            <body>
                <a>Missing href</a>
                <a href="">Empty href</a>
                <a href="/valid">Valid link</a>
            </body>
        </html>
    `;

    let results = analyzeLinks(parseHtml(missingHtml), pageUrl);

    const destinationFinding = finding(results, 'link-destinations');

    assert.equal(destinationFinding.status, 'failed');
    assert.equal(destinationFinding.details.missingHrefCount, 1);
    assert.equal(destinationFinding.details.emptyHrefCount, 1);

    console.log('PASS: Missing and empty destinations detected.');

    // Test 3: Invalid URL schemes.
    console.log('\nTest 3: Invalid link schemes');

    const invalidHtml = `
        <html>
            <body>
                <a href="javascript:alert(1)">Invalid link</a>
                <a href="/valid">Valid link</a>
            </body>
        </html>
    `;

    results = analyzeLinks(parseHtml(invalidHtml), pageUrl);

    assert.equal(
        finding(results, 'link-destinations').details.invalidHrefCount,
        1
    );

    console.log('PASS: Invalid link schemes detected.');

    // Test 4: Missing accessible names.
    console.log('\nTest 4: Link accessibility');

    const accessibilityHtml = `
        <html>
            <body>
                <a href="/first"></a>
                <a href="/second" aria-label="Open dashboard"></a>
                <a href="/third">
                    <img src="/logo.png" alt="Company logo">
                </a>
            </body>
        </html>
    `;

    results = analyzeLinks(parseHtml(accessibilityHtml), pageUrl);

    assert.equal(
        finding(results, 'link-accessibility').status,
        'warning'
    );

    assert.equal(
        finding(results, 'link-accessibility').details.inaccessibleNameCount,
        1
    );

    console.log('PASS: Inaccessible links detected.');

    // Test 5: New-tab security.
    console.log('\nTest 5: New-tab security');

    const newTabHtml = `
        <html>
            <body>
                <a href="https://other.com" target="_blank">
                    External link
                </a>

                <a
                    href="https://another.com"
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    Secure external link
                </a>
            </body>
        </html>
    `;

    results = analyzeLinks(parseHtml(newTabHtml), pageUrl);

    assert.equal(
        finding(results, 'new-tab-security').status,
        'warning'
    );

    assert.equal(
        finding(results, 'new-tab-security').details.affectedCount,
        1
    );

    console.log('PASS: New-tab security issue detected.');

    // Test 6: Empty webpage link inventory.
    console.log('\nTest 6: Page without links');

    results = analyzeLinks(
        parseHtml('<html><body><p>No links here.</p></body></html>'),
        pageUrl
    );

    assert.equal(
        finding(results, 'link-inventory').details.summary.totalLinks,
        0
    );

    assert.equal(
        finding(results, 'link-destinations').status,
        'passed'
    );

    console.log('PASS: Pages without links handled correctly.');

    // Test 7: Invalid inputs.
    console.log('\nTest 7: Invalid analyzer inputs');

    assert.throws(
        () => analyzeLinks(null, pageUrl),
        /Cheerio document/
    );

    assert.throws(
        () => analyzeLinks(parseHtml('<html></html>'), 'invalid-url'),
        /valid HTTP or HTTPS/
    );

    console.log('PASS: Invalid inputs rejected.');

    console.log('\nAll link analyzer tests passed!\n');
}

try {
    runTests();
} catch (error) {
    console.error('\nTEST FAILED:', error.message);
    process.exitCode = 1;
}
