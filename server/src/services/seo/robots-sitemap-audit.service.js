
async function defaultFetchResource(url) {
    return fetch(url, {
        headers: {
            'User-Agent': 'VisibilityIQ-SEO-Audit/1.0'
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(10000)
    });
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

function decodeXmlValue(value) {
    return value
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'");
}

function extractSitemapUrls(xml) {
    const urls = [];

    const regex = /<loc(?:\s[^>]*)?>([\s\S]*?)<\/loc>/gi;

    let match;

    while ((match = regex.exec(xml)) !== null) {
        const value = decodeXmlValue(match[1].trim());

        if (value) urls.push(value);
    }

    return urls;
}

function isValidSitemapXml(xml) {
    return (
        /<\s*(?:\w+:)?urlset(?:\s|>)/i.test(xml) ||
        /<\s*(?:\w+:)?sitemapindex(?:\s|>)/i.test(xml)
    );
}

function isSitemapIndex(xml) {
    return /<\s*(?:\w+:)?sitemapindex(?:\s|>)/i.test(xml);
}

async function fetchText(url, fetchResource) {
    const response = await fetchResource(url);

    if (!response || typeof response.text !== 'function') {
        throw new Error('Invalid HTTP response.');
    }

    return {
        status: response.status,
        ok: response.ok,
        content: await response.text()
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

async function analyzeSitemap(url, fetchResource) {
    let response;

    try {
        response = await fetchText(url, fetchResource);
    } catch (error) {
        return createResult({
            id: 'sitemap-availability',
            title: 'Sitemap availability',
            status: 'failed',
            severity: 'medium',
            message: 'The sitemap could not be retrieved.',
            recommendation: 'Check that the sitemap URL is accessible.',
            details: {
                url,
                error: error.message
            }
        });
    }

    if (!response.ok) {
        return createResult({
            id: 'sitemap-availability',
            title: 'Sitemap availability',
            status: 'failed',
            severity: 'medium',
            message: `The sitemap request returned HTTP ${response.status}.`,
            recommendation: 'Verify the sitemap location and server response.',
            details: {
                url,
                statusCode: response.status
            }
        });
    }

    const xml = response.content;

    if (!isValidSitemapXml(xml)) {
        return createResult({
            id: 'sitemap-availability',
            title: 'Sitemap availability',
            status: 'failed',
            severity: 'medium',
            message: 'The retrieved document does not have a recognized XML sitemap root element.',
            recommendation: 'Provide a valid XML sitemap using urlset or sitemapindex.',
            details: {
                url
            }
        });
    }

    const urls = extractSitemapUrls(xml);

    const index = isSitemapIndex(xml);

    const invalidUrls = urls.filter(value => {
        try {
            const parsed = new URL(value);

            return !['http:', 'https:'].includes(parsed.protocol);
        } catch {
            return true;
        }
    });

    return createResult({
        id: 'sitemap-availability',
        title: 'Sitemap availability',
        status: invalidUrls.length > 0 ? 'warning' : 'passed',
        severity: invalidUrls.length > 0 ? 'medium' : 'none',
        message: index
            ? `A sitemap index containing ${urls.length} sitemap reference(s) was found.`
            : `A URL sitemap containing ${urls.length} URL(s) was found.`,
        recommendation: invalidUrls.length > 0
            ? 'Review invalid sitemap locations and ensure all entries use valid HTTP or HTTPS URLs.'
            : 'Keep the sitemap updated with canonical, discoverable URLs.',
        details: {
            url,
            type: index ? 'sitemap-index' : 'url-set',
            totalEntries: urls.length,
            invalidEntries: invalidUrls,
            sampleEntries: urls.slice(0, 20)
        }
    });
}

export async function analyzeRobotsAndSitemap(pageUrl, options = {}) {
    if (typeof pageUrl !== 'string') {
        throw new Error('A valid HTTP or HTTPS page URL is required.');
    }

    let parsedUrl;

    try {
        parsedUrl = new URL(pageUrl);

        if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
            throw new Error('Unsupported protocol.');
        }
    } catch {
        throw new Error('A valid HTTP or HTTPS page URL is required.');
    }

    const fetchResource = options.fetchResource || defaultFetchResource;

    if (typeof fetchResource !== 'function') {
        throw new Error('A valid resource fetcher is required.');
    }

    const robots = await analyzeRobotsTxt(
        parsedUrl.href,
        fetchResource
    );

    // Use declared sitemap locations, or fall back to /sitemap.xml.
    const sitemapUrls = robots.sitemapUrls.length > 0
        ? robots.sitemapUrls
        : [new URL('/sitemap.xml', parsedUrl.origin).href];

    // Limit discovery to ten sitemap resources.
    const selectedSitemaps = [...new Set(sitemapUrls)].slice(0, 10);

    const sitemapResults = await Promise.all(
        selectedSitemaps.map(url =>
            analyzeSitemap(url, fetchResource)
        )
    );

    const results = [
        robots.result,
        ...sitemapResults
    ];

    return results;
}

export default analyzeRobotsAndSitemap;
