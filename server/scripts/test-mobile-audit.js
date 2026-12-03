
import assert from 'node:assert/strict';

import { parseHtml } from '../src/services/seo/html-parser.service.js';

import {
    analyzeMobileCompatibility
} from '../src/services/seo/mobile-audit.service.js';

function finding(results, id) {
    const result = results.find(item => item.id === id);

    assert.ok(result, `Finding "${id}" was not returned.`);

    return result;
}

function runTests() {
    console.log('\nVisibilityIQ Mobile Compatibility Tests\n');

    // Test 1: Correct viewport configuration.
    console.log('Test 1: Valid mobile viewport');

    const validHtml = `
        <html>
            <head>
                <meta name="viewport" content="width=device-width, initial-scale=1">
            </head>
        </html>
    `;

    let results = analyzeMobileCompatibility(parseHtml(validHtml));

    assert.equal(
        finding(results, 'mobile-viewport').status,
        'passed'
    );

    assert.equal(
        finding(results, 'mobile-zoom-accessibility').status,
        'passed'
    );

    console.log('PASS: Valid viewport detected.');

    // Test 2: Missing viewport.
    console.log('\nTest 2: Missing viewport');

    results = analyzeMobileCompatibility(
        parseHtml('<html><head></head><body></body></html>')
    );

    assert.equal(
        finding(results, 'mobile-viewport').status,
        'failed'
    );

    console.log('PASS: Missing viewport detected.');

    // Test 3: Fixed viewport width.
    console.log('\nTest 3: Fixed viewport width');

    const fixedWidthHtml = `
        <html>
            <head>
                <meta name="viewport" content="width=1024, initial-scale=1">
            </head>
        </html>
    `;

    results = analyzeMobileCompatibility(parseHtml(fixedWidthHtml));

    assert.equal(
        finding(results, 'mobile-viewport').status,
        'warning'
    );

    console.log('PASS: Fixed viewport width detected.');

    // Test 4: User zoom disabled.
    console.log('\nTest 4: Restricted zoom');

    const restrictedZoomHtml = `
        <html>
            <head>
                <meta name="viewport"
                    content="width=device-width, initial-scale=1, user-scalable=no">
            </head>
        </html>
    `;

    results = analyzeMobileCompatibility(
        parseHtml(restrictedZoomHtml)
    );

    assert.equal(
        finding(results, 'mobile-zoom-accessibility').status,
        'warning'
    );

    console.log('PASS: Restricted zoom detected.');

    // Test 5: Restrictive maximum scale.
    console.log('\nTest 5: Maximum scale restriction');

    const maximumScaleHtml = `
        <html>
            <head>
                <meta name="viewport"
                    content="width=device-width, initial-scale=1, maximum-scale=1">
            </head>
        </html>
    `;

    results = analyzeMobileCompatibility(
        parseHtml(maximumScaleHtml)
    );

    assert.equal(
        finding(results, 'mobile-zoom-accessibility').status,
        'warning'
    );

    console.log('PASS: Maximum scale restriction detected.');

    // Test 6: Duplicate viewport tags.
    console.log('\nTest 6: Duplicate viewport tags');

    const duplicateHtml = `
        <html>
            <head>
                <meta name="viewport" content="width=device-width, initial-scale=1">
                <meta name="viewport" content="width=1024">
            </head>
        </html>
    `;

    results = analyzeMobileCompatibility(parseHtml(duplicateHtml));

    assert.equal(
        finding(results, 'mobile-viewport').status,
        'warning'
    );

    console.log('PASS: Duplicate viewport tags detected.');

    // Test 7: Invalid analyzer input.
    console.log('\nTest 7: Invalid analyzer input');

    assert.throws(
        () => analyzeMobileCompatibility(null),
        /Cheerio document/
    );

    console.log('PASS: Invalid input rejected.');

    console.log('\nAll mobile compatibility tests passed!\n');
}

try {
    runTests();
} catch (error) {
    console.error('\nTEST FAILED:', error.message);
    process.exitCode = 1;
}
