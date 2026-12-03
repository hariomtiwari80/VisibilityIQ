
import assert from 'node:assert/strict';

import {
    analyzeRobotsAndSitemap
} from '../src/services/seo/robots-sitemap-audit.service.js';

function createResponse(status, content) {
    return {
        status,
        ok: status >= 200 && status < 300,
        text: async () => content
    };
}

function createMockFetcher(resources) {
    const requestedUrls = [];

    const fetchResource = async url => {
        requestedUrls.push(url);

        if (!(url in resources)) {
            return createResponse(404, 'Not found');
        }

        const resource = resources[url];

        if (resource instanceof Error) {
            throw resource;
        }

        return createResponse(
            resource.status,
            resource.content
        );
    };

    return {
        fetchResource,
        requestedUrls
    };
}

async function validateTestUrl(value) {
    const url = new URL(value);

    if (['localhost', '127.0.0.1', '::1'].includes(url.hostname)) {
        throw new Error('Private test URL blocked.');
    }

    return url;
}

function runTests() {
    return (async () => {
        console.log('\nVisibilityIQ Robots and Sitemap Tests\n');

        const pageUrl = 'https://example.com/article';

        const robotsUrl = 'https://example.com/robots.txt';
        const sitemapUrl = 'https://example.com/sitemap.xml';

        // Test 1: Robots and sitemap available.
        console.log('Test 1: Complete robots and sitemap');

        const robotsContent = `
            User-agent: *
            Disallow: /admin/
            Allow: /public/

            User-agent: Googlebot
            Disallow: /private/

            Sitemap: https://example.com/sitemap.xml
        `;

        const sitemapContent = `
            <?xml version="1.0" encoding="UTF-8"?>
            <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
                <url>
                    <loc>https://example.com/</loc>
                </url>
                <url>
                    <loc>https://example.com/about</loc>
                </url>
            </urlset>
        `;

        let mock = createMockFetcher({
            [robotsUrl]: {
                status: 200,
                content: robotsContent
            },
            [sitemapUrl]: {
                status: 200,
                content: sitemapContent
            }
        });

        let results = await analyzeRobotsAndSitemap(pageUrl, {
            fetchResource: mock.fetchResource,
            validateUrl: validateTestUrl
        });

        assert.equal(results.length, 2);
        assert.equal(results[0].status, 'passed');
        assert.equal(results[1].status, 'passed');

        assert.equal(
            results[0].details.groups[0].disallow[0],
            '/admin/'
        );
        assert.equal(results[0].details.userAgentGroups, 2);
        assert.equal(
            results[0].details.groups[1].userAgents[0],
            'Googlebot'
        );

        assert.equal(
            results[1].details.totalEntries,
            2
        );

        console.log('PASS: Robots and sitemap analyzed.');

        // Test 2: Missing robots.txt.
        console.log('\nTest 2: Missing robots.txt');

        mock = createMockFetcher({
            [robotsUrl]: {
                status: 404,
                content: 'Not found'
            },
            [sitemapUrl]: {
                status: 200,
                content: sitemapContent
            }
        });

        results = await analyzeRobotsAndSitemap(pageUrl, {
            fetchResource: mock.fetchResource,
            validateUrl: validateTestUrl
        });

        assert.equal(results[0].status, 'warning');
        assert.equal(results[1].status, 'passed');

        console.log('PASS: Missing robots.txt handled correctly.');

        // Test 3: Sitemap fallback.
        console.log('\nTest 3: Default sitemap discovery');

        const basicRobots = `
            User-agent: *
            Disallow:
        `;

        mock = createMockFetcher({
            [robotsUrl]: {
                status: 200,
                content: basicRobots
            },
            [sitemapUrl]: {
                status: 200,
                content: sitemapContent
            }
        });

        results = await analyzeRobotsAndSitemap(pageUrl, {
            fetchResource: mock.fetchResource,
            validateUrl: validateTestUrl
        });

        assert.ok(mock.requestedUrls.includes(sitemapUrl));

        console.log('PASS: Default sitemap location checked.');

        // Test 4: Sitemap index.
        console.log('\nTest 4: Sitemap index');

        const sitemapIndex = `
            <?xml version="1.0"?>
            <sitemapindex>
                <sitemap>
                    <loc>https://example.com/sitemap-pages.xml</loc>
                </sitemap>
                <sitemap>
                    <loc>https://example.com/sitemap-posts.xml</loc>
                </sitemap>
            </sitemapindex>
        `;

        mock = createMockFetcher({
            [robotsUrl]: {
                status: 200,
                content: 'User-agent: *',
            },
            [sitemapUrl]: {
                status: 200,
                content: sitemapIndex
            }
        });

        results = await analyzeRobotsAndSitemap(pageUrl, {
            fetchResource: mock.fetchResource,
            validateUrl: validateTestUrl
        });

        assert.equal(results[1].details.type, 'sitemap-index');
        assert.equal(results[1].details.totalEntries, 2);

        console.log('PASS: Sitemap index recognized.');

        // Test 5: Recursively inspect child sitemaps within the depth limit.
        console.log('\nTest 5: Recursive child sitemap inspection');

        const childIndexUrl = 'https://example.com/sitemap-child-index.xml';
        const leafSitemapUrl = 'https://example.com/sitemap-leaf.xml';
        const recursiveIndex = `
            <sitemapindex>
                <sitemap><loc>${childIndexUrl}</loc></sitemap>
            </sitemapindex>
        `;
        const nestedIndex = `
            <sitemapindex>
                <sitemap><loc>${leafSitemapUrl}</loc></sitemap>
            </sitemapindex>
        `;

        mock = createMockFetcher({
            [robotsUrl]: {
                status: 200,
                content: `Sitemap: ${sitemapUrl}`
            },
            [sitemapUrl]: {
                status: 200,
                content: recursiveIndex
            },
            [childIndexUrl]: {
                status: 200,
                content: nestedIndex
            },
            [leafSitemapUrl]: {
                status: 200,
                content: sitemapContent
            }
        });

        results = await analyzeRobotsAndSitemap(pageUrl, {
            fetchResource: mock.fetchResource,
            validateUrl: validateTestUrl
        });

        assert.equal(results.length, 4);
        assert.ok(mock.requestedUrls.includes(leafSitemapUrl));

        console.log('PASS: Nested child sitemaps inspected.');

        // Test 5: Invalid XML structure.
        console.log('\nTest 6: Invalid sitemap XML');

        mock = createMockFetcher({
            [robotsUrl]: {
                status: 200,
                content: 'User-agent: *'
            },
            [sitemapUrl]: {
                status: 200,
                content: '<html><body>Not a sitemap</body></html>'
            }
        });

        results = await analyzeRobotsAndSitemap(pageUrl, {
            fetchResource: mock.fetchResource,
            validateUrl: validateTestUrl
        });

        assert.equal(results[1].status, 'failed');

        console.log('PASS: Invalid sitemap structure detected.');

        // Test 7: Invalid URL inside sitemap.
        console.log('\nTest 7: Invalid sitemap entries');

        const invalidEntrySitemap = `
            <urlset>
                <url>
                    <loc>https://example.com/valid</loc>
                </url>
                <url>
                    <loc>not-a-valid-url</loc>
                </url>
            </urlset>
        `;

        mock = createMockFetcher({
            [robotsUrl]: {
                status: 200,
                content: 'User-agent: *'
            },
            [sitemapUrl]: {
                status: 200,
                content: invalidEntrySitemap
            }
        });

        results = await analyzeRobotsAndSitemap(pageUrl, {
            fetchResource: mock.fetchResource,
            validateUrl: validateTestUrl
        });

        assert.equal(results[1].status, 'warning');
        assert.equal(results[1].details.invalidEntries.length, 1);

        console.log('PASS: Invalid sitemap entries detected.');

        // Test 8: Network failure.
        console.log('\nTest 8: Robots network failure');

        mock = createMockFetcher({
            [robotsUrl]: new Error('Connection refused'),
            [sitemapUrl]: {
                status: 200,
                content: sitemapContent
            }
        });

        results = await analyzeRobotsAndSitemap(pageUrl, {
            fetchResource: mock.fetchResource,
            validateUrl: validateTestUrl
        });

        assert.equal(results[0].status, 'warning');

        console.log('PASS: Network failure handled.');

        // Test 9: Unsafe declared sitemap URLs are never fetched.
        console.log('\nTest 9: Unsafe sitemap URL');

        mock = createMockFetcher({
            [robotsUrl]: {
                status: 200,
                content: 'Sitemap: http://127.0.0.1/private.xml'
            }
        });

        results = await analyzeRobotsAndSitemap(pageUrl, {
            fetchResource: mock.fetchResource,
            validateUrl: validateTestUrl
        });

        assert.equal(mock.requestedUrls.length, 1);
        assert.equal(results[1].details.availability, 'not-checked');

        console.log('PASS: Unsafe sitemap URL was not fetched.');

        // Test 10: Oversized responses are rejected.
        console.log('\nTest 10: Oversized sitemap response');

        mock = createMockFetcher({
            [robotsUrl]: {
                status: 200,
                content: 'User-agent: *'
            },
            [sitemapUrl]: {
                status: 200,
                content: 'x'.repeat((2 * 1024 * 1024) + 1)
            }
        });

        results = await analyzeRobotsAndSitemap(pageUrl, {
            fetchResource: mock.fetchResource,
            validateUrl: validateTestUrl
        });

        assert.equal(results[1].status, 'warning');
        assert.match(results[1].details.error, /2 MB size limit/);

        console.log('PASS: Oversized sitemap response rejected.');

        // Test 11: Invalid input.
        console.log('\nTest 11: Invalid analyzer input');

        await assert.rejects(
            () => analyzeRobotsAndSitemap('invalid-url'),
            /valid HTTP or HTTPS/
        );

        console.log('PASS: Invalid input rejected.');

        console.log('\nAll robots and sitemap tests passed!\n');
    })();
}

runTests().catch(error => {
    console.error('\nTEST FAILED:', error.message);
    process.exitCode = 1;
});

