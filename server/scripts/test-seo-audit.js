
import assert from 'node:assert/strict';

import { runSeoAudit } from '../src/services/seo/seo-audit.service.js';

const sampleHtml = `
    <!DOCTYPE html>
    <html>
        <head>
            <meta name="viewport" content="width=device-width, initial-scale=1">
        </head>
        <body>
            <h1>VisibilityIQ SEO Audit</h1>
            <h2>Technical SEO</h2>

            <a href="/about">About us</a>
        </body>
    </html>
`;

const fakePage = {
    requestedUrl: 'https://example.com',
    finalUrl: 'https://example.com/',
    statusCode: 200,
    contentType: 'text/html',
    html: sampleHtml,
    fetchedAt: new Date()
};

async function validateTestUrl(value) {
    return new URL(value);
}

function createRobotsOptions() {
    const sitemapUrl = 'https://example.com/sitemap.xml';
    const resources = {
        'https://example.com/robots.txt': `Sitemap: ${sitemapUrl}`,
        [sitemapUrl]: '<urlset><url><loc>https://example.com/</loc></url></urlset>'
    };

    return {
        validateUrl: validateTestUrl,
        fetchResource: async url => {
            const content = resources[url];

            return {
                status: content ? 200 : 404,
                ok: Boolean(content),
                text: async () => content || 'Not found'
            };
        }
    };
}

async function runMockedAudit(url, options = {}) {
    return runSeoAudit(url, {
        robotsOptions: createRobotsOptions(),
        ...options
    });
}

async function runTests() {
    console.log('\nVisibilityIQ SEO Orchestration Tests\n');

    // Test 1: Run all core analyzers.
    console.log('Test 1: Core analyzer execution');

    let fetchCount = 0;

    const report = await runMockedAudit('https://example.com', {
        fetcher: async () => {
            fetchCount++;
            return fakePage;
        }
    });

    assert.equal(fetchCount, 1);

    assert.deepEqual(
        report.modules.map(module => module.id),
        [
            'headings',
            'metadata',
            'images',
            'links',
            'social',
            'mobile',
            'robots-sitemap'
        ]
    );

    assert.equal(report.completed, true);
    assert.equal(report.moduleErrors.length, 0);

    console.log('PASS: All SEO analyzers executed.');
    console.log('PASS: Website fetched only once.');

    // Test 2: Check aggregation.
    console.log('\nTest 2: Result aggregation');

    assert.equal(
        report.summary.totalChecks,
        report.findings.length
    );
    assert.equal(report.summary.failedModules, 0);
    assert.ok(report.summary.score >= 0 && report.summary.score <= 100);
    assert.equal(report.summary.scoreLabel, 'VisibilityIQ audit score');

    console.log('PASS: Findings aggregated correctly.');

    // Test 3: Additional analyzer registration.
    console.log('\nTest 3: Additional analyzer integration');

    const extendedReport = await runMockedAudit(
        'https://example.com',
        {
            fetcher: async () => fakePage,

            additionalAnalyzers: [
                {
                    id: 'metadata',

                    name: 'Page Metadata',

                    run: ({ $ }) => [
                        {
                            id: 'test-metadata',
                            category: 'Metadata',
                            title: 'Metadata test',
                            status: 'passed',
                            severity: 'none',
                            message: 'Metadata test completed.',
                            recommendation: 'No changes required.',
                            details: {}
                        }
                    ]
                }
            ]
        }
    );

    assert.equal(extendedReport.modules.length, 8);

    assert.equal(
        extendedReport.modules[7].id,
        'metadata'
    );

    assert.equal(
        extendedReport.summary.totalChecks,
        extendedReport.findings.length
    );

    console.log('PASS: Additional analyzer registered.');

    // Test 4: Handle an analyzer failure.
    console.log('\nTest 4: Analyzer failure handling');

    const errorReport = await runMockedAudit(
        'https://example.com',
        {
            fetcher: async () => fakePage,

            additionalAnalyzers: [
                {
                    id: 'sample-failure',

                    run: () => {
                        throw new Error('Simulated analyzer failure.');
                    }
                }
            ]
        }
    );

    assert.equal(errorReport.completed, false);

    assert.equal(errorReport.moduleErrors.length, 1);

    assert.equal(
        errorReport.moduleErrors[0].module,
        'sample-failure'
    );

    console.log('PASS: Failed analyzer reported without stopping other checks.');

    // Test 5: Fetching failure.
    console.log('\nTest 5: Website fetching failure');

    await assert.rejects(
        () => runMockedAudit('https://example.com', {
            fetcher: async () => {
                throw new Error('Website unavailable.');
            }
        }),
        /Website unavailable/
    );

    console.log('PASS: Fetching errors propagated correctly.');

    // Test 6: Invalid additional analyzer.
    console.log('\nTest 6: Invalid analyzer registration');

    await assert.rejects(
        () => runMockedAudit('https://example.com', {
            fetcher: async () => fakePage,
            additionalAnalyzers: [{ id: 'invalid' }]
        }),
        /id and a run function/
    );

    console.log('PASS: Invalid analyzer registration rejected.');

    console.log('\nAll SEO orchestration tests passed!\n');
}

runTests().catch(error => {
    console.error('\nTEST FAILED:', error.message);
    process.exitCode = 1;
});