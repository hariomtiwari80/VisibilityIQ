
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
        category: 'Content Structure',
        title,
        status,
        severity,
        message,
        recommendation,
        details
    };
}

// Extract readable text from a heading.
// Image alt text is also considered when a heading
// contains an image instead of ordinary text.
function getHeadingText($, element) {
    const $heading = $(element);

    const text = $heading.text()
        .replace(/\s+/g, ' ')
        .trim();

    const imageAlt = $heading
        .find('img[alt]')
        .map((_, image) => $(image).attr('alt') || '')
        .get()
        .filter(Boolean)
        .join(' ')
        .trim();

    return [text, imageAlt]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
}

// Extract all headings in their document order.
export function extractHeadingOutline($) {
    const outline = [];

    const headingCounts = {
        h1: 0,
        h2: 0,
        h3: 0,
        h4: 0,
        h5: 0,
        h6: 0
    };

    $('h1, h2, h3, h4, h5, h6').each((_, element) => {
        const tag = element.tagName.toLowerCase();
        const level = Number(tag.substring(1));
        const text = getHeadingText($, element);

        headingCounts[tag]++;

        outline.push({
            tag,
            level,
            text,
            position: outline.length + 1
        });
    });

    return {
        outline,
        headingCounts
    };
}

// Check 1: Primary H1 heading.
function analyzePrimaryHeading(outline, headingCounts) {
    const h1Headings = outline.filter(item => item.level === 1);

    const meaningfulH1 = h1Headings.filter(item => item.text);

    if (h1Headings.length === 0) {
        return createResult({
            id: 'primary-heading',
            title: 'Primary H1 heading',
            status: 'failed',
            severity: 'high',
            message: 'No H1 heading was found on the webpage.',
            recommendation: 'Add a clear H1 heading that describes the main topic of the page.',
            details: {
                h1Count: 0
            }
        });
    }

    if (meaningfulH1.length === 0) {
        return createResult({
            id: 'primary-heading',
            title: 'Primary H1 heading',
            status: 'failed',
            severity: 'high',
            message: 'H1 elements were found, but none contain meaningful text.',
            recommendation: 'Add descriptive text to the main H1 heading.',
            details: {
                h1Count: h1Headings.length
            }
        });
    }

    if (meaningfulH1.length > 1) {
        return createResult({
            id: 'primary-heading',
            title: 'Primary H1 heading',
            status: 'warning',
            severity: 'low',
            message: `Multiple H1 headings were found (${meaningfulH1.length}).`,
            recommendation: 'Review whether the page has one clearly identifiable primary topic.',
            details: {
                h1Count: headingCounts.h1,
                headings: meaningfulH1.map(item => item.text)
            }
        });
    }

    if (h1Headings.length > meaningfulH1.length) {
        return createResult({
            id: 'primary-heading',
            title: 'Primary H1 heading',
            status: 'warning',
            severity: 'medium',
            message: 'An empty H1 element was found.',
            recommendation: 'Remove the empty H1 element or give it meaningful heading text.',
            details: {
                h1Count: headingCounts.h1,
                primaryHeading: meaningfulH1[0].text
            }
        });
    }

    return createResult({
        id: 'primary-heading',
        title: 'Primary H1 heading',
        status: 'passed',
        severity: 'none',
        message: 'One meaningful H1 heading was found.',
        recommendation: 'No changes required.',
        details: {
            h1Count: headingCounts.h1,
            primaryHeading: meaningfulH1[0].text
        }
    });
}

// Check 2: Empty heading elements.
function analyzeEmptyHeadings(outline) {
    const emptyHeadings = outline.filter(item => !item.text);

    if (emptyHeadings.length > 0) {
        return createResult({
            id: 'empty-headings',
            title: 'Empty heading elements',
            status: 'warning',
            severity: 'medium',
            message: `${emptyHeadings.length} empty heading element(s) were found.`,
            recommendation: 'Add meaningful text to empty headings or remove unnecessary heading elements.',
            details: {
                count: emptyHeadings.length,
                elements: emptyHeadings.map(item => ({
                    tag: item.tag,
                    position: item.position
                }))
            }
        });
    }

    return createResult({
        id: 'empty-headings',
        title: 'Empty heading elements',
        status: 'passed',
        severity: 'none',
        message: 'No empty heading elements were found.',
        recommendation: 'No changes required.',
        details: {
            count: 0
        }
    });
}

// Check 3: Heading hierarchy.
function analyzeHeadingHierarchy(outline, headingCounts) {
    const meaningfulHeadings = outline.filter(item => item.text);

    const hierarchyIssues = [];

    for (let i = 1; i < meaningfulHeadings.length; i++) {
        const previous = meaningfulHeadings[i - 1];
        const current = meaningfulHeadings[i];

        if (current.level > previous.level + 1) {
            hierarchyIssues.push({
                previousHeading: {
                    tag: previous.tag,
                    text: previous.text
                },
                currentHeading: {
                    tag: current.tag,
                    text: current.text
                },
                skippedLevels: current.level - previous.level - 1
            });
        }
    }

    if (hierarchyIssues.length > 0) {
        return createResult({
            id: 'heading-hierarchy',
            title: 'Heading hierarchy',
            status: 'warning',
            severity: 'medium',
            message: `${hierarchyIssues.length} heading hierarchy jump(s) were detected.`,
            recommendation: 'Organize headings sequentially without unnecessarily skipping heading levels.',
            details: {
                headingCounts,
                issues: hierarchyIssues,
                outline
            }
        });
    }

    return createResult({
        id: 'heading-hierarchy',
        title: 'Heading hierarchy',
        status: 'passed',
        severity: 'none',
        message: 'No skipped heading levels were detected.',
        recommendation: 'No changes required.',
        details: {
            headingCounts,
            issues: [],
            outline
        }
    });
}

// Main exported analyzer.
export function analyzeHeadings($) {
    if (!$ || typeof $.html !== 'function') {
        throw new Error('A valid Cheerio document is required.');
    }

    const { outline, headingCounts } = extractHeadingOutline($);

    return [
        analyzePrimaryHeading(outline, headingCounts),
        analyzeEmptyHeadings(outline),
        analyzeHeadingHierarchy(outline, headingCounts)
    ];
}

export default analyzeHeadings;