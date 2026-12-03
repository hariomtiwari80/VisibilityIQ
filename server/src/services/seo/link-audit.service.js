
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
        category: 'Links',
        title,
        status,
        severity,
        message,
        recommendation,
        details
    };
}

function getAccessibleName($, element) {
    const $link = $(element);

    const text = $link.text().replace(/\s+/g, ' ').trim();

    const ariaLabel = String(
        $link.attr('aria-label') || ''
    ).trim();

    const imageAlt = $link
        .find('img')
        .map((_, image) => String($(image).attr('alt') || '').trim())
        .get()
        .filter(Boolean)
        .join(' ');

    return [ariaLabel, text, imageAlt]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function classifyHref(href, pageUrl) {
    if (!href) {
        return 'empty';
    }

    const value = href.trim();

    if (!value) {
        return 'empty';
    }

    if (value.startsWith('#')) {
        return 'same-page';
    }

    try {
        const destination = new URL(value, pageUrl);
        const protocol = destination.protocol.toLowerCase();

        if (protocol === 'http:' || protocol === 'https:') {
            const currentPage = new URL(pageUrl);

            return destination.origin === currentPage.origin
                ? 'internal'
                : 'external';
        }

        if (protocol === 'mailto:' || protocol === 'tel:') {
            return 'non-web';
        }

        return 'invalid';
    } catch {
        return 'invalid';
    }
}

export function extractLinkInventory($, pageUrl) {
    const links = [];

    const summary = {
        totalLinks: 0,
        internalCount: 0,
        externalCount: 0,
        samePageCount: 0,
        nonWebCount: 0,
        missingHrefCount: 0,
        emptyHrefCount: 0,
        invalidHrefCount: 0,
        inaccessibleNameCount: 0,
        insecureNewTabCount: 0
    };

    $('a').each((index, element) => {
        const $link = $(element);

        const hasHref = $link.attr('href') !== undefined;
        const rawHref = hasHref ? String($link.attr('href')) : null;

        const href = rawHref === null ? null : rawHref.trim();

        const type = classifyHref(href, pageUrl);

        const accessibleName = getAccessibleName($, element);

        const target = String(
            $link.attr('target') || ''
        ).toLowerCase();

        const rel = String(
            $link.attr('rel') || ''
        ).toLowerCase().split(/\s+/).filter(Boolean);

        const insecureNewTab =
            target === '_blank' &&
            !rel.includes('noopener') &&
            !rel.includes('noreferrer');

        const hasAccessibleName = Boolean(accessibleName);

        const destination = ['internal', 'external'].includes(type)
            ? new URL(href, pageUrl).href
            : href;

        summary.totalLinks++;

        if (type === 'internal') summary.internalCount++;
        if (type === 'external') summary.externalCount++;
        if (type === 'same-page') summary.samePageCount++;
        if (type === 'non-web') summary.nonWebCount++;

        if (!hasHref) summary.missingHrefCount++;
        else if (!href) summary.emptyHrefCount++;

        if (type === 'invalid') summary.invalidHrefCount++;

        if (!hasAccessibleName) summary.inaccessibleNameCount++;

        if (insecureNewTab) summary.insecureNewTabCount++;

        links.push({
            position: index + 1,
            type,
            href: destination,
            accessibleName: accessibleName || null,
            target: target || null,
            rel,
            hasAccessibleName,
            insecureNewTab
        });
    });

    return {
        links,
        summary
    };
}

function analyzeLinkDistribution(summary) {
    return createResult({
        id: 'link-distribution',
        title: 'Internal and external links',
        status: 'passed',
        severity: 'none',
        message: `${summary.internalCount} internal and ${summary.externalCount} external links were found.`,
        recommendation: 'Maintain useful internal links and relevant external references.',
        details: {
            internalCount: summary.internalCount,
            externalCount: summary.externalCount,
            samePageCount: summary.samePageCount,
            nonWebCount: summary.nonWebCount
        }
    });
}

function analyzeLinkDestinations(links, summary) {
    const problems = links
        .filter(link =>
            link.type === 'empty' || link.type === 'invalid'
        )
        .slice(0, 10);

    const issueCount =
        summary.missingHrefCount +
        summary.emptyHrefCount +
        summary.invalidHrefCount;

    if (issueCount > 0) {
        return createResult({
            id: 'link-destinations',
            title: 'Link destinations',
            status: 'failed',
            severity: 'medium',
            message: `${issueCount} link(s) have missing, empty or invalid destinations.`,
            recommendation: 'Provide valid destinations for navigation links and remove unused anchor elements.',
            details: {
                missingHrefCount: summary.missingHrefCount,
                emptyHrefCount: summary.emptyHrefCount,
                invalidHrefCount: summary.invalidHrefCount,
                examples: problems
            }
        });
    }

    return createResult({
        id: 'link-destinations',
        title: 'Link destinations',
        status: 'passed',
        severity: 'none',
        message: 'All anchor elements have usable destinations.',
        recommendation: 'No changes required.',
        details: {
            totalLinks: summary.totalLinks
        }
    });
}

function analyzeLinkAccessibility(links, summary) {
    const inaccessible = links
        .filter(link => !link.hasAccessibleName)
        .slice(0, 10);

    if (summary.inaccessibleNameCount > 0) {
        return createResult({
            id: 'link-accessibility',
            title: 'Link accessibility',
            status: 'warning',
            severity: 'medium',
            message: `${summary.inaccessibleNameCount} link(s) have no identifiable accessible name.`,
            recommendation: 'Add descriptive link text, an aria-label or meaningful image alt text.',
            details: {
                inaccessibleNameCount: summary.inaccessibleNameCount,
                examples: inaccessible
            }
        });
    }

    return createResult({
        id: 'link-accessibility',
        title: 'Link accessibility',
        status: 'passed',
        severity: 'none',
        message: 'All links have identifiable accessible names.',
        recommendation: 'No changes required.',
        details: {
            inaccessibleNameCount: 0
        }
    });
}

function analyzeNewTabSecurity(summary) {
    if (summary.insecureNewTabCount > 0) {
        return createResult({
            id: 'new-tab-security',
            title: 'New-tab link security',
            status: 'warning',
            severity: 'low',
            message: `${summary.insecureNewTabCount} link(s) opening in new tabs lack explicit noopener or noreferrer.`,
            recommendation: 'Add rel="noopener" to links using target="_blank".',
            details: {
                affectedCount: summary.insecureNewTabCount
            }
        });
    }

    return createResult({
        id: 'new-tab-security',
        title: 'New-tab link security',
        status: 'passed',
        severity: 'none',
        message: 'No insecure new-tab link configurations were detected.',
        recommendation: 'No changes required.',
        details: {
            affectedCount: 0
        }
    });
}

export function analyzeLinks($, pageUrl) {
    if (!$ || typeof $.html !== 'function') {
        throw new Error('A valid Cheerio document is required.');
    }

    try {
        const url = new URL(pageUrl);

        if (!['http:', 'https:'].includes(url.protocol)) {
            throw new Error('Unsupported protocol.');
        }
    } catch {
        throw new Error('A valid HTTP or HTTPS page URL is required.');
    }

    const { links, summary } = extractLinkInventory($, pageUrl);

    return [
        analyzeLinkDistribution(summary),
        analyzeLinkDestinations(links, summary),
        analyzeLinkAccessibility(links, summary),
        analyzeNewTabSecurity(summary),
        createResult({
            id: 'link-inventory',
            title: 'Link inventory',
            status: 'passed',
            severity: 'none',
            message: `${summary.totalLinks} anchor element(s) were analyzed.`,
            recommendation: 'Review the link inventory when investigating navigation issues.',
            details: {
                summary,
                links: links.slice(0, 50)
            }
        })
    ];
}

export default analyzeLinks;
