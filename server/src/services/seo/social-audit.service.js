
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
        category: 'Social Metadata',
        title,
        status,
        severity,
        message,
        recommendation,
        details
    };
}

function readMeta($, attribute, value) {
    const elements = $('meta').filter((_, element) => {
        return String($(element).attr(attribute) || '')
            .trim()
            .toLowerCase() === value.toLowerCase();
    });

    return {
        count: elements.length,
        value: String(
            elements.first().attr('content') || ''
        ).trim()
    };
}

function isValidHttpUrl(value, pageUrl) {
    if (!value) return false;

    try {
        const url = new URL(value, pageUrl);

        return ['http:', 'https:'].includes(url.protocol);
    } catch {
        return false;
    }
}

function analyzeOpenGraph($, pageUrl) {
    const fields = {
        title: readMeta($, 'property', 'og:title'),
        description: readMeta($, 'property', 'og:description'),
        image: readMeta($, 'property', 'og:image'),
        url: readMeta($, 'property', 'og:url'),
        type: readMeta($, 'property', 'og:type')
    };

    const missing = [];
    const invalid = [];
    const duplicates = [];

    for (const [name, field] of Object.entries(fields)) {
        if (field.count === 0 || !field.value) {
            missing.push(name);
        }

        if (field.count > 1) {
            duplicates.push(name);
        }
    }

    if (
        fields.image.value &&
        !isValidHttpUrl(fields.image.value, pageUrl)
    ) {
        invalid.push('image');
    }

    if (
        fields.url.value &&
        !isValidHttpUrl(fields.url.value, pageUrl)
    ) {
        invalid.push('url');
    }

    const problemCount =
        missing.length + invalid.length + duplicates.length;

    const details = {
        title: fields.title.value || null,
        description: fields.description.value || null,
        image: fields.image.value || null,
        url: fields.url.value || null,
        type: fields.type.value || null,
        missing,
        invalid,
        duplicates
    };

    if (problemCount > 0) {
        return createResult({
            id: 'open-graph',
            title: 'Open Graph metadata',
            status: 'warning',
            severity: 'medium',
            message: `${problemCount} Open Graph metadata issue(s) were detected.`,
            recommendation: 'Provide valid and unique Open Graph metadata for accurate social sharing previews.',
            details
        });
    }

    return createResult({
        id: 'open-graph',
        title: 'Open Graph metadata',
        status: 'passed',
        severity: 'none',
        message: 'All five recommended Open Graph properties were found.',
        recommendation: 'No changes required.',
        details
    });
}

function analyzeTwitterCards($, pageUrl) {
    const card = readMeta($, 'name', 'twitter:card');
    const title = readMeta($, 'name', 'twitter:title');
    const description = readMeta($, 'name', 'twitter:description');
    const image = readMeta($, 'name', 'twitter:image');

    const ogTitle = readMeta($, 'property', 'og:title');
    const ogDescription = readMeta($, 'property', 'og:description');
    const ogImage = readMeta($, 'property', 'og:image');

    const supportedCards = [
        'summary',
        'summary_large_image'
    ];

    const missing = [];
    const duplicates = [];
    const invalid = [];

    const effectiveTitle = title.value || ogTitle.value;
    const effectiveDescription = description.value || ogDescription.value;
    const effectiveImage = image.value || ogImage.value;

    if (!effectiveTitle) missing.push('title');
    if (!effectiveDescription) missing.push('description');
    if (!effectiveImage) missing.push('image');

    if (card.count === 0 || !card.value) {
        missing.push('card');
    } else if (!supportedCards.includes(card.value.toLowerCase())) {
        invalid.push('card');
    }

    if (image.value && !isValidHttpUrl(image.value, pageUrl)) {
        invalid.push('image');
    }

    for (const [name, field] of Object.entries({
        card,
        title,
        description,
        image
    })) {
        if (field.count > 1) {
            duplicates.push(name);
        }
    }

    const details = {
        card: card.value || null,
        title: effectiveTitle || null,
        description: effectiveDescription || null,
        image: effectiveImage || null,
        titleSource: title.value ? 'Twitter' : ogTitle.value ? 'Open Graph' : null,
        descriptionSource: description.value
            ? 'Twitter'
            : ogDescription.value
                ? 'Open Graph'
                : null,
        imageSource: image.value ? 'Twitter' : ogImage.value ? 'Open Graph' : null,
        missing,
        invalid,
        duplicates
    };

    if (missing.length + invalid.length + duplicates.length > 0) {
        return createResult({
            id: 'twitter-card',
            title: 'Twitter Card metadata',
            status: 'warning',
            severity: 'low',
            message: 'Twitter Card metadata is incomplete or contains invalid values.',
            recommendation: 'Add a supported Twitter card type and ensure title, description and image metadata are available.',
            details
        });
    }

    return createResult({
        id: 'twitter-card',
        title: 'Twitter Card metadata',
        status: 'passed',
        severity: 'none',
        message: 'A supported Twitter Card configuration was found.',
        recommendation: 'No changes required.',
        details
    });
}

export function analyzeSocialMetadata($, pageUrl) {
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

    return [
        analyzeOpenGraph($, pageUrl),
        analyzeTwitterCards($, pageUrl)
    ];
}

export default analyzeSocialMetadata;
