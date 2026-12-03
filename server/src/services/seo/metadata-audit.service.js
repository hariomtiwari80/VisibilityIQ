const TITLE_MIN_LENGTH = 30;
const TITLE_MAX_LENGTH = 60;

const DESCRIPTION_MIN_LENGTH = 120;
const DESCRIPTION_MAX_LENGTH = 160;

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
        category: 'Metadata',
        title,
        status,
        severity,
        message,
        recommendation,
        details
    };
}

// 1. Page title analysis
function analyzeTitle($) {
    const titles = $('title');
    const title = titles.first().text().trim();

    if (!title) {
        return createResult({
            id: 'page-title',
            title: 'Page title',
            status: 'failed',
            severity: 'high',
            message: 'The webpage does not have a title.',
            recommendation: 'Add a descriptive title that accurately represents the page.'
        });
    }

    if (titles.length > 1) {
        return createResult({
            id: 'page-title',
            title: 'Page title',
            status: 'failed',
            severity: 'medium',
            message: 'Multiple title elements were found.',
            recommendation: 'Use one clear title element per webpage.',
            details: {
                count: titles.length
            }
        });
    }

    if (title.length < TITLE_MIN_LENGTH || title.length > TITLE_MAX_LENGTH) {
        return createResult({
            id: 'page-title',
            title: 'Page title',
            status: 'warning',
            severity: 'low',
            message: `The page title contains ${title.length} characters.`,
            recommendation: `Consider a concise, descriptive title of approximately ${TITLE_MIN_LENGTH}-${TITLE_MAX_LENGTH} characters.`,
            details: {
                value: title,
                length: title.length
            }
        });
    }

    return createResult({
        id: 'page-title',
        title: 'Page title',
        status: 'passed',
        severity: 'none',
        message: 'A descriptive page title was found.',
        recommendation: 'No changes required.',
        details: {
            value: title,
            length: title.length
        }
    });
}

// 2. Meta description analysis
function analyzeMetaDescription($) {
    const descriptions = $('meta[name="description"]');
    const description = String(
        descriptions.first().attr('content') || ''
    ).trim();

    if (!description) {
        return createResult({
            id: 'meta-description',
            title: 'Meta description',
            status: 'failed',
            severity: 'medium',
            message: 'The webpage does not have a meta description.',
            recommendation: 'Add a unique description summarizing the page content.'
        });
    }

    if (descriptions.length > 1) {
        return createResult({
            id: 'meta-description',
            title: 'Meta description',
            status: 'failed',
            severity: 'medium',
            message: 'Multiple meta description tags were found.',
            recommendation: 'Keep one relevant meta description per webpage.',
            details: {
                count: descriptions.length
            }
        });
    }

    if (
        description.length < DESCRIPTION_MIN_LENGTH ||
        description.length > DESCRIPTION_MAX_LENGTH
    ) {
        return createResult({
            id: 'meta-description',
            title: 'Meta description',
            status: 'warning',
            severity: 'low',
            message: `The meta description contains ${description.length} characters.`,
            recommendation: 'Consider a more concise and descriptive summary.',
            details: {
                value: description,
                length: description.length
            }
        });
    }

    return createResult({
        id: 'meta-description',
        title: 'Meta description',
        status: 'passed',
        severity: 'none',
        message: 'A meta description of a suitable length was found.',
        recommendation: 'No changes required.',
        details: {
            value: description,
            length: description.length
        }
    });
}

// 3. Canonical URL analysis
function analyzeCanonical($, pageUrl) {
    const canonicals = $('link').filter((_, element) => {
        const rel = String($(element).attr('rel') || '')
            .toLowerCase()
            .split(/\s+/);

        return rel.includes('canonical');
    });

    if (canonicals.length === 0) {
        return createResult({
            id: 'canonical-url',
            title: 'Canonical URL',
            status: 'warning',
            severity: 'medium',
            message: 'No canonical URL was specified.',
            recommendation: 'Add a canonical link identifying the preferred version of this page.'
        });
    }

    if (canonicals.length > 1) {
        return createResult({
            id: 'canonical-url',
            title: 'Canonical URL',
            status: 'failed',
            severity: 'high',
            message: 'Multiple canonical tags were found.',
            recommendation: 'Keep one canonical link that identifies the preferred page URL.',
            details: {
                count: canonicals.length
            }
        });
    }

    const href = String(canonicals.first().attr('href') || '').trim();

    let canonicalUrl;

    try {
        canonicalUrl = new URL(href, pageUrl);

        if (!['http:', 'https:'].includes(canonicalUrl.protocol)) {
            throw new Error('Invalid protocol.');
        }
    } catch {
        return createResult({
            id: 'canonical-url',
            title: 'Canonical URL',
            status: 'failed',
            severity: 'medium',
            message: 'The canonical URL is invalid.',
            recommendation: 'Provide a valid HTTP or HTTPS canonical URL.',
            details: {
                value: href
            }
        });
    }

    return createResult({
        id: 'canonical-url',
        title: 'Canonical URL',
        status: 'passed',
        severity: 'none',
        message: 'A valid canonical URL was found.',
        recommendation: 'No changes required.',
        details: {
            value: canonicalUrl.href
        }
    });
}

// 4. Robots meta analysis
function analyzeRobots($) {
    const directives = [];

    $('meta[name]').each((_, element) => {
        const name = String($(element).attr('name') || '')
            .trim()
            .toLowerCase();

        if (name !== 'robots' && name !== 'googlebot') {
            return;
        }

        const content = String($(element).attr('content') || '');

        const tokens = content
            .toLowerCase()
            .split(/[,\s]+/)
            .filter(Boolean);

        directives.push({
            crawler: name,
            content: tokens
        });
    });

    const noindex = directives.filter(item =>
        item.content.includes('noindex') ||
        item.content.includes('none')
    );

    const nofollow = directives.filter(item =>
        item.content.includes('nofollow') ||
        item.content.includes('none')
    );

    if (noindex.length > 0) {
        return createResult({
            id: 'robots-meta',
            title: 'Robots meta directives',
            status: 'failed',
            severity: 'high',
            message: 'A noindex directive is present for one or more crawlers.',
            recommendation: 'Review the indexing restrictions if this page should appear in search results.',
            details: {
                directives,
                blockedIndexingFor: noindex.map(item => item.crawler),
                blockedFollowingFor: nofollow.map(item => item.crawler)
            }
        });
    }

    if (nofollow.length > 0) {
        return createResult({
            id: 'robots-meta',
            title: 'Robots meta directives',
            status: 'warning',
            severity: 'medium',
            message: 'A nofollow directive is present.',
            recommendation: 'Review whether search engines should follow links on this page.',
            details: {
                directives,
                blockedFollowingFor: nofollow.map(item => item.crawler)
            }
        });
    }

    return createResult({
        id: 'robots-meta',
        title: 'Robots meta directives',
        status: 'passed',
        severity: 'none',
        message: 'No restrictive robots meta directives were found.',
        recommendation: 'No changes required.',
        details: {
            directives
        }
    });
}

// Main exported analyzer
export function analyzeMetadata($, pageUrl) {
    if (!$ || typeof $.html !== 'function') {
        throw new Error('A valid Cheerio document is required.');
    }

    try {
        new URL(pageUrl);
    } catch {
        throw new Error('A valid page URL is required.');
    }

    return [
        analyzeTitle($),
        analyzeMetaDescription($),
        analyzeCanonical($, pageUrl),
        analyzeRobots($)
    ];
}

export default analyzeMetadata;