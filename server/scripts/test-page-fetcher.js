
import assert from 'node:assert/strict';
import { fetchPage } from '../src/services/page-fetcher.service.js';

async function runTests() {
    console.log('\nTesting VisibilityIQ Page Fetcher...\n');

    // Test 1: Fetch a real public website.
    console.log('Test 1: Fetching https://example.com');

    const page = await fetchPage('https://example.com');

    assert.ok(page.html.length > 0);
    assert.equal(page.contentType, 'text/html');
    assert.ok(page.statusCode >= 200 && page.statusCode < 400);

    console.log('PASS: Website fetched successfully.');
    console.log('HTTP Status:', page.statusCode);
    console.log('HTML Size:', page.html.length, 'characters');

    // Test 2: Block localhost.
    console.log('\nTest 2: Blocking localhost');

    await assert.rejects(
        () => fetchPage('http://127.0.0.1'),
        /non-public IP/i
    );

    console.log('PASS: Localhost blocked.');

    // Test 3: Block private IP addresses.
    console.log('\nTest 3: Blocking private IP');

    await assert.rejects(
        () => fetchPage('http://192.168.1.1'),
        /non-public IP/i
    );

    console.log('PASS: Private IP blocked.');

    // Test 4: Reject unsupported protocols.
    console.log('\nTest 4: Rejecting FTP');

    await assert.rejects(
        () => fetchPage('ftp://example.com'),
        /Only HTTP and HTTPS/i
    );

    console.log('PASS: Unsupported protocol rejected.');

    console.log('\nAll Page Fetcher tests passed!\n');
}

runTests().catch(error => {
    console.error('\nTEST FAILED:', error.message);
    process.exitCode = 1;
});
