
import assert from 'node:assert/strict';

import { parseHtml } from '../src/services/seo/html-parser.service.js';

import {
    analyzeHeadings,
    extractHeadingOutline
} from '../src/services/seo/heading-audit.service.js';

function getFinding(results, id) {
    const result = results.find(item => item.id === id);

    assert.ok(result, `Finding "${id}" was not returned.`);

    return result;
}

function runTests() {
    console.log('\nVisibilityIQ Heading Analyzer Tests\n');

    // Test 1: Proper heading hierarchy.
    console.log('Test 1: Correct heading structure');

    const goodHtml = `
        <html>
            <body>
                <h1>VisibilityIQ SEO Audit Platform</h1>
                <h2>What is SEO?</h2>
                <h3>Technical SEO</h3>
                <h3>On-page SEO</h3>
                <h2>Why SEO matters</h2>
            </body>
        </html>
    `;

    let $ = parseHtml(goodHtml);
    let results = analyzeHeadings($);

    assert.equal(results.length, 3);

    assert.equal(
        getFinding(results, 'primary-heading').status,
        'passed'
    );

    assert.equal(
        getFinding(results, 'empty-headings').status,
        'passed'
    );

    assert.equal(
        getFinding(results, 'heading-hierarchy').status,
        'passed'
    );

    console.log('PASS: Correct heading structure detected.');

    // Test 2: Missing H1.
    console.log('\nTest 2: Missing H1');

    const missingH1Html = `
        <html>
            <body>
                <h2>About our company</h2>
                <h3>Our services</h3>
            </body>
        </html>
    `;

    results = analyzeHeadings(parseHtml(missingH1Html));

    assert.equal(
        getFinding(results, 'primary-heading').status,
        'failed'
    );

    console.log('PASS: Missing H1 detected.');

    // Test 3: Multiple H1 headings.
    console.log('\nTest 3: Multiple H1 headings');

    const multipleH1Html = `
        <html>
            <body>
                <h1>First main heading</h1>
                <h1>Second main heading</h1>
            </body>
        </html>
    `;

    results = analyzeHeadings(parseHtml(multipleH1Html));

    assert.equal(
        getFinding(results, 'primary-heading').status,
        'warning'
    );

    console.log('PASS: Multiple H1 headings detected.');

    // Test 4: Empty heading elements.
    console.log('\nTest 4: Empty headings');

    const emptyHeadingHtml = `
        <html>
            <body>
                <h1>Website overview</h1>
                <h2> </h2>
                <h3>Technical information</h3>
            </body>
        </html>
    `;

    results = analyzeHeadings(parseHtml(emptyHeadingHtml));

    assert.equal(
        getFinding(results, 'empty-headings').status,
        'warning'
    );

    assert.equal(
        getFinding(results, 'empty-headings').details.count,
        1
    );

    console.log('PASS: Empty heading detected.');

    // Test 5: Skipped heading levels.
    console.log('\nTest 5: Heading hierarchy jumps');

    const skippedHeadingHtml = `
        <html>
            <body>
                <h1>SEO Fundamentals</h1>
                <h3>Technical SEO</h3>
                <h4>Crawling and indexing</h4>
            </body>
        </html>
    `;

    results = analyzeHeadings(parseHtml(skippedHeadingHtml));

    const hierarchy = getFinding(results, 'heading-hierarchy');

    assert.equal(hierarchy.status, 'warning');
    assert.equal(hierarchy.details.issues.length, 1);
    assert.equal(hierarchy.details.issues[0].skippedLevels, 1);

    console.log('PASS: Skipped heading levels detected.');

    // Test 6: Heading outline extraction.
    console.log('\nTest 6: Heading outline extraction');

    const outlineHtml = `
        <html>
            <body>
                <h1>VisibilityIQ <span>SEO</span> Audit</h1>
                <h2>   Technical   SEO   </h2>
                <h3>Metadata Analysis</h3>
            </body>
        </html>
    `;

    $ = parseHtml(outlineHtml);

    const extracted = extractHeadingOutline($);

    assert.equal(extracted.outline.length, 3);

    assert.equal(
        extracted.outline[0].text,
        'VisibilityIQ SEO Audit'
    );

    assert.equal(
        extracted.outline[1].text,
        'Technical SEO'
    );

    assert.equal(extracted.headingCounts.h1, 1);
    assert.equal(extracted.headingCounts.h2, 1);
    assert.equal(extracted.headingCounts.h3, 1);

    console.log('PASS: Heading outline extracted correctly.');

    // Test 7: No headings at all.
    console.log('\nTest 7: Page without headings');

    results = analyzeHeadings(
        parseHtml('<html><body><p>Some content</p></body></html>')
    );

    assert.equal(
        getFinding(results, 'primary-heading').status,
        'failed'
    );

    console.log('PASS: Page without headings detected.');

    // Test 8: Invalid input.
    console.log('\nTest 8: Invalid analyzer input');

    assert.throws(
        () => analyzeHeadings(null),
        /Cheerio document/
    );

    console.log('PASS: Invalid input rejected.');

    console.log('\nAll heading analyzer tests passed!\n');
}

try {
    runTests();
} catch (error) {
    console.error('\nTEST FAILED:', error.message);
    process.exitCode = 1;
}
