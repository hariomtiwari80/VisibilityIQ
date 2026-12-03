
import { load } from 'cheerio';
import { validatePublicHttpUrl } from '../../utils/url-validation.js';

const REQUEST_TIMEOUT_MS = 10000;
const MAX_RESPONSE_SIZE = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const MAX_SITEMAP_REQUESTS = 10;
const MAX_SITEMAP_DEPTH = 2;

async function cancelResponse(response) {
    try {
        await response.body?.cancel();
    } catch {
        // The response is already being discarded.
    }
}

async function readResponseText(response) {
    const contentLength = Number(response.headers?.get?.('content-length'));

    if (
        Number.isFinite(contentLength) &&
        contentLength > MAX_RESPONSE_SIZE
    ) {
        throw new Error('Resource response exceeds the 2 MB size limit.');
    }

    if (!response.body?.getReader) {
        const content = await response.text();

        if (Buffer.byteLength(content, 'utf8') > MAX_RESPONSE_SIZE) {
            throw new Error('Resource response exceeds the 2 MB size limit.');
        }

        return content;
    }

    const reader = response.body.getReader();
    const chunks = [];
    let totalSize = 0;

    try {
        while (true) {
            const { done, value } = await reader.read();

            if (done) break;

            totalSize += value.byteLength;

            if (totalSize > MAX_RESPONSE_SIZE) {
                await reader.cancel();
                throw new Error('Resource response exceeds the 2 MB size limit.');
            }

            chunks.push(Buffer.from(value));
        }
    } finally {
        reader.releaseLock();
    }

    return Buffer.concat(chunks).toString('utf8');
}

async function defaultFetchResource(inputUrl) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const initialHostname = new URL(inputUrl).hostname.toLowerCase();
    let currentUrl = inputUrl;
    let redirectCount = 0;

    try {
        while (true) {
            const safeUrl = await validatePublicHttpUrl(currentUrl);
            const response = await fetch(safeUrl, {
                headers: {
                    'User-Agent': 'VisibilityIQ-SEO-Audit/1.0'
                },
                redirect: 'manual',
                signal: controller.signal
            });

            if ([301, 302, 303, 307, 308].includes(response.status)) {
                const location = response.headers.get('location');
                await cancelResponse(response);

                if (!location) {
                    throw new Error('Resource redirect has no destination.');
                }

                if (redirectCount >= MAX_REDIRECTS) {
                    throw new Error('Maximum resource redirect limit exceeded.');
                }

                const nextUrl = new URL(location, safeUrl);

                if (nextUrl.hostname.toLowerCase() !== initialHostname) {
                    throw new Error('Cross-host resource redirects are not allowed.');
                }

                currentUrl = nextUrl.href;
                redirectCount++;
                continue;
            }

            let content;

            try {
                content = await readResponseText(response);
            } catch (error) {
                await cancelResponse(response);
                throw error;
            }

            return {
                status: response.status,
                ok: response.ok,
                text: async () => content
            };
        }
    } catch (error) {
        if (controller.signal.aborted) {
            throw new Error(
                `Resource request timed out after ${REQUEST_TIMEOUT_MS / 1000} seconds.`
            );
        }

        throw error;
    } finally {
        clearTimeout(timeout);
    }
}

function createResult({
    id,
    title,
    status,
    severity,
    message,
    recommendation,
    details = {}
}) {
    return {
        id,
        category: 'Robots and Sitemap',
        title,
        status,
        severity,
        message,
        recommendation,
        details
    };
}

function parseRobotsTxt(content) {
    const groups = [];
    const sitemapUrls = [];

    let currentGroup = null;

    const lines = content.split(/\r?\n/);

    for (const rawLine of lines) {
        const line = rawLine.split('#')[0].trim();

        if (!line) continue;

        const separator = line.indexOf(':');

        if (separator === -1) continue;

        const directive = line
            .slice(0, separator)
            .trim()
            .toLowerCase();

        const value = line.slice(separator + 1).trim();

        if (directive === 'sitemap') {
            if (value) sitemapUrls.push(value);
            continue;
        }

        if (directive === 'user-agent') {
            if (!currentGroup || currentGroup.hasRules) {
                currentGroup = {
                    userAgents: [],
                    allow: [],
                    disallow: [],
                    hasRules: false
                };

                groups.push(currentGroup);
            }

            if (value) {
                currentGroup.userAgents.push(value);
            }

            continue;
        }

        if (!currentGroup) continue;

        if (directive === 'allow' || directive === 'disallow') {
            currentGroup.hasRules = true;

            // An empty Disallow means no path is disallowed.
            if (!value) continue;

            currentGroup[directive].push(value);
        }
    }

    return {
        groups,
        sitemapUrls: [...new Set(sitemapUrls)]
    };
}

function localName(element) {
    return String(element?.name || element?.tagName || '')
        .split(':')
        .pop()
        .toLowerCase();
}

function parseSitemapXml(xml) {
    let $;

    try {
        $ = load(xml, { xmlMode: true });
    } catch {
        return null;
    }

    const root = $.root().children().first().get(0);
    const rootName = localName(root);

    if (rootName !== 'urlset' && rootName !== 'sitemapindex') {
        return null;
    }

    const document = xml.replace(/<!--[\s\S]*?-->/g, '').trim();
    const closingRoot = new RegExp(
        `<\\s*\\/\\s*(?:[\\w.-]+:)?${rootName}\\s*>\\s*$`,
        'i'
    );

    if (!closingRoot.test(document)) {
        return null;
    }

    const entries = [];

    $.root().find('*').each((_, element) => {
        if (localName(element) === 'loc') {
            const value = $(element).text().trim();

            if (value) entries.push(value);
        }
    });

    return {
        type: rootName === 'sitemapindex' ? 'sitemap-index' : 'url-set',
        entries
    };
}

async function fetchText(url, fetchResource) {
    const response = await fetchResource(url);

    if (!response || typeof response.text !== 'function') {
        throw new Error('Invalid HTTP response.');
    }

    const content = await response.text();

    if (
        typeof content !== 'string' ||
        Buffer.byteLength(content, 'utf8') > MAX_RESPONSE_SIZE
    ) {
        throw new Error('Resource response exceeds the 2 MB size limit.');
    }

    return {
        status: response.status,
        ok: response.ok,
        content
    };
}

async function analyzeRobotsTxt(pageUrl, fetchResource) {
    const origin = new URL(pageUrl).origin;

    const robotsUrl = new URL('/robots.txt', origin).href;

    let response;

    try {
        response = await fetchText(robotsUrl, fetchResource);
    } catch (error) {
        return {
            result: createResult({
                id: 'robots-availability',
                title: 'Robots.txt availability',
                status: 'warning',
                severity: 'medium',
                message: 'The robots.txt resource could not be retrieved.',
                recommendation: 'Check that the website exposes an accessible robots.txt file.',
                details: {
                    url: robotsUrl,
                    error: error.message
                }
            }),
            sitemapUrls: []
        };
    }

    if (!response.ok) {
        return {
            result: createResult({
                id: 'robots-availability',
                title: 'Robots.txt availability',
                status: response.status === 404 ? 'warning' : 'failed',
                severity: response.status === 404 ? 'low' : 'medium',
                message: `The robots.txt request returned HTTP ${response.status}.`,
                recommendation: 'Review the robots.txt endpoint and its accessibility.',
                details: {
                    url: robotsUrl,
                    statusCode: response.status
                }
            }),
            sitemapUrls: []
        };
    }

    const parsed = parseRobotsTxt(response.content);

    const result = createResult({
        id: 'robots-availability',
        title: 'Robots.txt availability',
        status: 'passed',
        severity: 'none',
        message: 'The robots.txt file was retrieved successfully.',
        recommendation: 'Review crawler rules to ensure important website sections remain accessible.',
        details: {
            url: robotsUrl,
            userAgentGroups: parsed.groups.length,
            groups: parsed.groups,
            sitemapDeclarations: parsed.sitemapUrls
        }
    });

    return {
        result,
        sitemapUrls: parsed.sitemapUrls
    };
}

function skippedSitemapResult(url, reason) {
    return createResult({
        id: 'sitemap-availability',
        title: 'Sitemap availability',
        status: 'warning',
        severity: 'low',
        message: 'The sitemap was not checked because it is outside the safe audit limits.',
        recommendation: 'Keep sitemap resources on the audited website and within the supported request limits.',
        details: {
            url,
            availability: 'not-checked',
            reason
        }
    });
}

async function validateSitemapResourceUrl(value, origin, validateUrl) {
    let url;

    try {
        url = new URL(value);
    } catch {
        throw new Error('The sitemap URL is invalid.');
    }

    if (
        !['http:', 'https:'].includes(url.protocol) ||
        url.username ||
        url.password
    ) {
        throw new Error('Only credential-free HTTP and HTTPS sitemap URLs are allowed.');
    }

    if (url.origin !== origin) {
        throw new Error('Cross-origin sitemap resources are not checked.');
    }

    const validatedUrl = await validateUrl(url.href);
    const safeUrl = validatedUrl instanceof URL
        ? validatedUrl
        : new URL(validatedUrl?.href || url.href);

    if (safeUrl.origin !== origin) {
        throw new Error('The validated sitemap URL changed origin.');
    }

    return safeUrl.href;
}

function isValidPageUrl(value) {
    try {
        const url = new URL(value);

        return (
            ['http:', 'https:'].includes(url.protocol) &&
            !url.username &&
            !url.password
        );
    } catch {
        return false;
    }
}

function isValidSitemapEntry(value) {
    try {
        const url = new URL(value);

        return (
            ['http:', 'https:'].includes(url.protocol) &&
            !url.username &&
            !url.password
        );
    } catch {
        return false;
    }
}

async function analyzeSitemap(url, context, depth = 0) {
    if (depth > MAX_SITEMAP_DEPTH) {
        return [skippedSitemapResult(url, 'Maximum sitemap recursion depth reached.')];
    }

    if (context.requestCount >= MAX_SITEMAP_REQUESTS) {
        return [skippedSitemapResult(url, 'Maximum sitemap request count reached.')];
    }

    if (context.visited.has(url)) {
        return [skippedSitemapResult(url, 'Sitemap was already inspected.')];
    }

    context.visited.add(url);
    context.requestCount++;

    let response;

    try {
        response = await fetchText(url, context.fetchResource);
    } catch (error) {
        return [createResult({
            id: 'sitemap-availability',
            title: 'Sitemap availability',
            status: 'warning',
            severity: 'medium',
            message: 'The sitemap could not be retrieved or exceeded the supported response limits.',
            recommendation: 'Check that the sitemap is available and does not exceed the 2 MB response limit.',
            details: {
                url,
                availability: 'unavailable',
                error: error.message
            }
        })];
    }

    if (!response.ok) {
        return [createResult({
            id: 'sitemap-availability',
            title: 'Sitemap availability',
            status: 'warning',
            severity: response.status === 404 ? 'low' : 'medium',
            message: `The sitemap request returned HTTP ${response.status}.`,
            recommendation: 'Verify the sitemap location and server response.',
            details: {
                url,
                availability: 'unavailable',
                statusCode: response.status
            }
        })];
    }

    const sitemap = parseSitemapXml(response.content);

    if (!sitemap) {
        return [createResult({
            id: 'sitemap-availability',
            title: 'Sitemap availability',
            status: 'failed',
            severity: 'medium',
            message: 'The retrieved document is not a recognized, parseable XML sitemap.',
            recommendation: 'Provide a well-formed XML sitemap using urlset or sitemapindex.',
            details: {
                url,
                availability: 'available-invalid'
            }
        })];
    }

    const invalidEntries = sitemap.type === 'url-set'
        ? sitemap.entries.filter(value => !isValidSitemapEntry(value))
        : [];

    const result = createResult({
        id: 'sitemap-availability',
        title: 'Sitemap availability',
        status: invalidEntries.length > 0 ? 'warning' : 'passed',
        severity: invalidEntries.length > 0 ? 'medium' : 'none',
        message: sitemap.type === 'sitemap-index'
            ? `A sitemap index containing ${sitemap.entries.length} child sitemap reference(s) was found.`
            : `A URL sitemap containing ${sitemap.entries.length} URL(s) was found.`,
        recommendation: invalidEntries.length > 0
            ? 'Review invalid sitemap entries and ensure page locations use valid HTTP or HTTPS URLs.'
            : 'Keep the sitemap updated with canonical, discoverable URLs.',
        details: {
            url,
            type: sitemap.type,
            totalEntries: sitemap.entries.length,
            invalidEntries,
            sampleEntries: sitemap.entries.slice(0, 20)
        }
    });

    if (sitemap.type !== 'sitemap-index') {
        return [result];
    }

    const childResults = [];

    for (const childUrl of sitemap.entries) {
        if (context.requestCount >= MAX_SITEMAP_REQUESTS) {
            childResults.push(
                skippedSitemapResult(childUrl, 'Maximum sitemap request count reached.')
            );
            continue;
        }

        let safeChildUrl;

        try {
            safeChildUrl = await validateSitemapResourceUrl(
                childUrl,
                context.origin,
                context.validateUrl
            );
        } catch (error) {
            childResults.push(skippedSitemapResult(childUrl, error.message));
            continue;
        }

        childResults.push(
            ...await analyzeSitemap(safeChildUrl, context, depth + 1)
        );
    }

    return [result, ...childResults];
}

export async function analyzeRobotsAndSitemap(pageUrl, options = {}) {
    if (typeof pageUrl !== 'string' || !isValidPageUrl(pageUrl)) {
        throw new Error('A valid HTTP or HTTPS page URL is required.');
    }

    let parsedUrl;

    try {
        parsedUrl = new URL(pageUrl);
    } catch {
        throw new Error('A valid HTTP or HTTPS page URL is required.');
    }

    const fetchResource = options.fetchResource || defaultFetchResource;
    const validateUrl = options.validateUrl || validatePublicHttpUrl;

    if (typeof fetchResource !== 'function') {
        throw new Error('A valid resource fetcher is required.');
    }

    if (typeof validateUrl !== 'function') {
        throw new Error('A valid URL validator is required.');
    }

    const validatedPageUrl = await validateUrl(parsedUrl.href);
    parsedUrl = validatedPageUrl instanceof URL
        ? validatedPageUrl
        : new URL(validatedPageUrl?.href || parsedUrl.href);

    const robots = await analyzeRobotsTxt(
        parsedUrl.href,
        fetchResource
    );

    const sitemapUrls = robots.sitemapUrls.length > 0
        ? robots.sitemapUrls
        : [new URL('/sitemap.xml', parsedUrl.origin).href];
    const context = {
        origin: parsedUrl.origin,
        fetchResource,
        validateUrl,
        requestCount: 0,
        visited: new Set()
    };
    const sitemapResults = [];
    const uniqueSitemaps = [...new Set(sitemapUrls)];

    for (const url of uniqueSitemaps.slice(0, MAX_SITEMAP_REQUESTS)) {
        if (context.requestCount >= MAX_SITEMAP_REQUESTS) {
            sitemapResults.push(
                skippedSitemapResult(url, 'Maximum sitemap request count reached.')
            );
            continue;
        }

        let safeUrl;

        try {
            safeUrl = await validateSitemapResourceUrl(
                url,
                context.origin,
                validateUrl
            );
        } catch (error) {
            sitemapResults.push(skippedSitemapResult(url, error.message));
            continue;
        }

        sitemapResults.push(
            ...await analyzeSitemap(safeUrl, context)
        );
    }

    if (uniqueSitemaps.length > MAX_SITEMAP_REQUESTS) {
        sitemapResults.push(createResult({
            id: 'sitemap-coverage',
            title: 'Sitemap coverage',
            status: 'warning',
            severity: 'low',
            message: `${uniqueSitemaps.length - MAX_SITEMAP_REQUESTS} declared sitemap URL(s) were not checked because of the request limit.`,
            recommendation: 'Reduce the number of sitemap declarations or review the first ten resources manually.',
            details: {
                notCheckedCount: uniqueSitemaps.length - MAX_SITEMAP_REQUESTS,
                maximumRequests: MAX_SITEMAP_REQUESTS
            }
        }));
    }

    const results = [
        robots.result,
        ...sitemapResults
    ];

    return results;
}

export default analyzeRobotsAndSitemap;
