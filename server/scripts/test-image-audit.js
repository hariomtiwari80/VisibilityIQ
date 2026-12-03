import assert from 'node:assert/strict';

import { parseHtml } from '../src/services/seo/html-parser.service.js';
import { analyzeImages } from '../src/services/seo/image-audit.service.js';

function finding(results, id) {
    const result = results.find(item => item.id === id);

    assert.ok(result, `Finding "${id}" was not returned.`);

    return result;
}

function runTests() {
    console.log('\nVisibilityIQ Image Analyzer Tests\n');

    const html = `
        <img src="/hero.jpg" alt="Site overview" width="1200" height="600" loading="eager">
        <img src="/decorative.svg" alt="" role="presentation" width="32" height="32" loading="lazy">
        <img src="">
        <img src="/invalid-loading.jpg" alt="Example" loading="sometimes">
    `;

    const results = analyzeImages(parseHtml(html));

    assert.equal(finding(results, 'image-alt-text').status, 'warning');
    assert.equal(
        finding(results, 'image-alt-text').details.affectedCount,
        1
    );
    assert.equal(finding(results, 'image-sources').status, 'failed');
    assert.equal(
        finding(results, 'image-dimensions').details.affectedCount,
        2
    );
    assert.equal(
        finding(results, 'image-loading').details.invalidLoadingCount,
        1
    );

    const noImages = analyzeImages(parseHtml('<html><body></body></html>'));

    assert.ok(noImages.every(item => item.status === 'not_applicable'));

    assert.throws(
        () => analyzeImages(null),
        /Cheerio document/
    );

    console.log('PASS: Image attributes and no-image pages analyzed.');
    console.log('All image analyzer tests passed!\n');
}

try {
    runTests();
} catch (error) {
    console.error('\nTEST FAILED:', error.message);
    process.exitCode = 1;
}
