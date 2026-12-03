
import { fetchPage } from '../page-fetcher.service.js';
import { parseHtml } from './html-parser.service.js';

import { analyzeHeadings } from './heading-audit.service.js';
import { analyzeImages } from './image-audit.service.js';
import { analyzeLinks } from './link-audit.service.js';
import { analyzeMetadata } from './metadata-audit.service.js';
import { analyzeMobileCompatibility } from './mobile-audit.service.js';
import { analyzeRobotsAndSitemap } from './robots-sitemap-audit.service.js';
import { analyzeSocialMetadata } from './social-audit.service.js';

const HTML_ANALYZERS = [
    {
        id: 'headings',
        name: 'Heading Structure',
        run: ({ $, page }) => analyzeHeadings($)
    },
    {
        id: 'metadata',
        name: 'Page Metadata',
        run: ({ $, page }) => analyzeMetadata($, page.finalUrl)
    },
    {
        id: 'images',
        name: 'Images',
        run: ({ $ }) => analyzeImages($)
    },
    {
        id: 'links',
        name: 'Link Analysis',
        run: ({ $, page }) => analyzeLinks($, page.finalUrl)
    },
    {
        id: 'social',
        name: 'Social Metadata',
        run: ({ $, page }) => analyzeSocialMetadata($, page.finalUrl)
    },
    {
        id: 'mobile',
        name: 'Mobile Compatibility',
        run: ({ $, page }) => analyzeMobileCompatibility($)
    }
];

function validateAnalyzer(analyzer) {
    return (
        analyzer &&
        typeof analyzer.id === 'string' &&
        analyzer.id.trim().length > 0 &&
        typeof analyzer.run === 'function'
    );
}

function normalizeFinding(finding, moduleName) {
    if (
        !finding ||
        typeof finding.id !== 'string' ||
        typeof finding.title !== 'string'
    ) {
        throw new Error('Analyzer returned a finding without an id or title.');
    }

    const status = finding.status || 'unknown';
    const severity = status === 'failed'
        ? 'error'
        : status === 'warning'
            ? 'warning'
            : 'info';
    const description = finding.message || finding.description || finding.title;

    return {
        id: finding.id,
        module: moduleName,
        category: finding.category || moduleName,
        title: finding.title,
        description,
        status,
        severity,
        recommendation: finding.recommendation || '',
        details: finding.details || {}
    };
}

function summarizeFindings(findings) {
    return findings.reduce((summary, finding) => {
        summary.totalChecks++;

        if (finding.status === 'passed') summary.passed++;
        if (finding.status === 'failed') summary.failed++;
        if (finding.status === 'warning') summary.warnings++;
        if (finding.severity === 'error') summary.errors++;

        return summary;
    }, {
        totalChecks: 0,
        passed: 0,
        failed: 0,
        warnings: 0,
        errors: 0
    });
}

function calculateScore(findings) {
    const eligible = findings.filter(finding =>
        ['passed', 'warning', 'failed'].includes(finding.status)
    );

    if (eligible.length === 0) return null;

    const points = eligible.reduce((total, finding) => {
        if (finding.status === 'passed') return total + 1;
        if (finding.status === 'warning') return total + 0.5;
        return total;
    }, 0);

    return Math.round((points / eligible.length) * 100);
}

export async function runSeoAudit(inputUrl, options = {}) {
    const {
        additionalAnalyzers = [],
        fetcher = fetchPage,
        robotsOptions = {}
    } = options;

    if (!Array.isArray(additionalAnalyzers)) {
        throw new Error('Additional analyzers must be provided as an array.');
    }

    if (typeof fetcher !== 'function') {
        throw new Error('A valid webpage fetcher is required.');
    }

    for (const analyzer of additionalAnalyzers) {
        if (!validateAnalyzer(analyzer)) {
            throw new Error(
                'Each additional analyzer must have an id and a run function.'
            );
        }
    }

    let page;

    try {
        page = await fetcher(inputUrl);
    } catch (error) {
        throw new Error(
            `Unable to fetch the website for auditing: ${error.message}`,
            { cause: error }
        );
    }

    if (!page || typeof page.html !== 'string') {
        throw new Error('The webpage fetcher returned invalid HTML data.');
    }

    let $;

    try {
        $ = parseHtml(page.html);
    } catch (error) {
        throw new Error(`Unable to parse the fetched webpage: ${error.message}`, {
            cause: error
        });
    }

    const finalUrl = page.finalUrl || page.requestedUrl || inputUrl;
    const robotsAnalyzer = {
        id: 'robots-sitemap',
        name: 'Robots and Sitemap',
        run: ({ page: fetchedPage }) => analyzeRobotsAndSitemap(
            fetchedPage.finalUrl || fetchedPage.requestedUrl || inputUrl,
            robotsOptions
        )
    };

    const analyzers = [
        ...HTML_ANALYZERS,
        robotsAnalyzer,
        ...additionalAnalyzers
    ];

    const modules = [];
    const moduleErrors = [];
    const findings = [];

    for (const analyzer of analyzers) {
        try {
            const results = await analyzer.run({
                $,
                page
            });

            if (!Array.isArray(results)) {
                throw new Error(
                    'Analyzer must return an array of findings.'
                );
            }

            const normalizedFindings = results.map(result =>
                normalizeFinding(result, analyzer.name || analyzer.id)
            );
            const moduleSummary = summarizeFindings(normalizedFindings);

            modules.push({
                id: analyzer.id,
                name: analyzer.name || analyzer.id,
                status: 'completed',
                summary: moduleSummary,
                findings: normalizedFindings
            });
            findings.push(...normalizedFindings);
        } catch (error) {
            const moduleError = {
                module: analyzer.id,
                message: error.message || 'Analyzer execution failed.'
            };

            moduleErrors.push(moduleError);
            modules.push({
                id: analyzer.id,
                name: analyzer.name || analyzer.id,
                status: 'error',
                summary: summarizeFindings([]),
                findings: [],
                error: moduleError.message
            });
        }
    }

    const summary = {
        ...summarizeFindings(findings),
        score: calculateScore(findings),
        scoreLabel: 'VisibilityIQ audit score',
        failedModules: moduleErrors.length
    };

    return {
        page: {
            requestedUrl: page.requestedUrl || inputUrl,
            finalUrl,
            statusCode: page.statusCode,
            contentType: page.contentType,
            fetchedAt: page.fetchedAt || new Date()
        },
        summary,
        modules,
        findings,
        moduleErrors,
        completed: moduleErrors.length === 0
    };
}

export default runSeoAudit;
