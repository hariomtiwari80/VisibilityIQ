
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
        category: 'Mobile Compatibility',
        title,
        status,
        severity,
        message,
        recommendation,
        details
    };
}

function extractViewport($) {
    const viewportTags = $('meta[name]').filter((_, element) => {
        return String($(element).attr('name') || '')
            .trim()
            .toLowerCase() === 'viewport';
    });

    const entries = viewportTags.map((_, element) => {
        return String($(element).attr('content') || '').trim();
    }).get();

    const directives = {};

    if (entries.length === 1) {
        entries[0].split(',').forEach(item => {
            const [key, ...valueParts] = item.split('=');

            if (!key || valueParts.length === 0) return;

            directives[key.trim().toLowerCase()] =
                valueParts.join('=').trim().toLowerCase();
        });
    }

    return {
        count: entries.length,
        entries,
        directives
    };
}

function analyzeViewportConfiguration(viewport) {
    if (viewport.count === 0) {
        return createResult({
            id: 'mobile-viewport',
            title: 'Mobile viewport configuration',
            status: 'failed',
            severity: 'high',
            message: 'No viewport meta tag was found.',
            recommendation: 'Add a viewport meta tag with width=device-width and a suitable initial scale.'
        });
    }

    if (viewport.count > 1) {
        return createResult({
            id: 'mobile-viewport',
            title: 'Mobile viewport configuration',
            status: 'warning',
            severity: 'medium',
            message: `${viewport.count} viewport meta tags were found.`,
            recommendation: 'Use one consistent viewport meta tag to avoid conflicting configurations.',
            details: {
                entries: viewport.entries
            }
        });
    }

    const width = viewport.directives.width;
    const initialScale = viewport.directives['initial-scale'];

    if (!width) {
        return createResult({
            id: 'mobile-viewport',
            title: 'Mobile viewport configuration',
            status: 'failed',
            severity: 'high',
            message: 'The viewport configuration does not specify a width.',
            recommendation: 'Set the viewport width to device-width.',
            details: {
                directives: viewport.directives
            }
        });
    }

    if (width !== 'device-width') {
        return createResult({
            id: 'mobile-viewport',
            title: 'Mobile viewport configuration',
            status: 'warning',
            severity: 'medium',
            message: `A fixed viewport width was specified (${width}).`,
            recommendation: 'Consider using width=device-width so the page adapts to the device screen.',
            details: {
                directives: viewport.directives
            }
        });
    }

    if (initialScale && !Number.isFinite(Number(initialScale))) {
        return createResult({
            id: 'mobile-viewport',
            title: 'Mobile viewport configuration',
            status: 'warning',
            severity: 'low',
            message: 'The initial-scale value is invalid.',
            recommendation: 'Use a valid numeric initial-scale value.',
            details: {
                directives: viewport.directives
            }
        });
    }

    return createResult({
        id: 'mobile-viewport',
        title: 'Mobile viewport configuration',
        status: 'passed',
        severity: 'none',
        message: 'The webpage uses a device-width viewport configuration.',
        recommendation: 'No changes required.',
        details: {
            directives: viewport.directives
        }
    });
}

function analyzeZoomAccessibility(viewport) {
    if (viewport.count !== 1) {
        return createResult({
            id: 'mobile-zoom-accessibility',
            title: 'Mobile zoom accessibility',
            status: 'warning',
            severity: 'low',
            message: 'Zoom accessibility could not be reliably evaluated because the viewport configuration is missing or duplicated.',
            recommendation: 'Provide one valid viewport meta tag and avoid restricting user zoom.',
            details: {
                viewportCount: viewport.count
            }
        });
    }

    const maximumScale = Number(
        viewport.directives['maximum-scale']
    );

    const userScalable = viewport.directives['user-scalable'];

    const zoomRestricted =
        userScalable === 'no' ||
        (
            Number.isFinite(maximumScale) &&
            maximumScale > 0 &&
            maximumScale <= 1
        );

    if (zoomRestricted) {
        return createResult({
            id: 'mobile-zoom-accessibility',
            title: 'Mobile zoom accessibility',
            status: 'warning',
            severity: 'medium',
            message: 'The viewport configuration may restrict users from zooming.',
            recommendation: 'Avoid user-scalable=no and restrictive maximum-scale values so users can enlarge content.',
            details: {
                userScalable: userScalable || null,
                maximumScale: Number.isFinite(maximumScale)
                    ? maximumScale
                    : null
            }
        });
    }

    return createResult({
        id: 'mobile-zoom-accessibility',
        title: 'Mobile zoom accessibility',
        status: 'passed',
        severity: 'none',
        message: 'No restrictive viewport zoom settings were detected.',
        recommendation: 'Continue allowing users to zoom and enlarge webpage content.',
        details: {
            userScalable: userScalable || null,
            maximumScale: Number.isFinite(maximumScale)
                ? maximumScale
                : null
        }
    });
}

export function analyzeMobileCompatibility($) {
    if (!$ || typeof $.html !== 'function') {
        throw new Error('A valid Cheerio document is required.');
    }

    const viewport = extractViewport($);

    return [
        analyzeViewportConfiguration(viewport),
        analyzeZoomAccessibility(viewport)
    ];
}

export default analyzeMobileCompatibility;
