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
        category: 'Images',
        title,
        status,
        severity,
        message,
        recommendation,
        details
    };
}

function inspectImages($) {
    const images = [];

    $('img').each((_, element) => {
        const $image = $(element);
        const alt = $image.attr('alt');
        const src = String($image.attr('src') || '').trim();
        const srcset = String($image.attr('srcset') || '').trim();
        const width = String($image.attr('width') || '').trim();
        const height = String($image.attr('height') || '').trim();
        const loading = String($image.attr('loading') || '')
            .trim()
            .toLowerCase();

        images.push({
            src: src || srcset || null,
            hasAlt: alt !== undefined,
            emptyAlt: alt !== undefined && !String(alt).trim(),
            decorative: String($image.attr('role') || '').toLowerCase() === 'presentation' ||
                String($image.attr('aria-hidden') || '').toLowerCase() === 'true',
            hasSource: Boolean(src || srcset),
            hasDimensions: (
                /^\d+$/.test(width) &&
                /^\d+$/.test(height) &&
                Number(width) > 0 &&
                Number(height) > 0
            ),
            loading
        });
    });

    return images;
}

function noImagesResult(id, title) {
    return createResult({
        id,
        title,
        status: 'not_applicable',
        severity: 'info',
        message: 'No images were found on the page.',
        recommendation: 'No changes required.',
        details: {
            imageCount: 0
        }
    });
}

export function analyzeImages($) {
    if (!$ || typeof $.html !== 'function') {
        throw new Error('A valid Cheerio document is required.');
    }

    const images = inspectImages($);

    if (images.length === 0) {
        return [
            noImagesResult('image-alt-text', 'Image alternative text'),
            noImagesResult('image-sources', 'Image sources'),
            noImagesResult('image-dimensions', 'Image dimensions'),
            noImagesResult('image-loading', 'Image loading hints')
        ];
    }

    const missingAlt = images.filter(image =>
        !image.hasAlt || (image.emptyAlt && !image.decorative)
    );
    const missingSources = images.filter(image => !image.hasSource);
    const missingDimensions = images.filter(image => !image.hasDimensions);
    const invalidLoading = images.filter(image =>
        image.loading && !['lazy', 'eager', 'auto'].includes(image.loading)
    );
    const missingLoading = images.filter(image => !image.loading);

    return [
        createResult({
            id: 'image-alt-text',
            title: 'Image alternative text',
            status: missingAlt.length > 0 ? 'warning' : 'passed',
            severity: missingAlt.length > 0 ? 'medium' : 'none',
            message: missingAlt.length > 0
                ? `${missingAlt.length} image(s) are missing meaningful alternative text.`
                : 'All images have alternative text or are marked decorative.',
            recommendation: missingAlt.length > 0
                ? 'Add concise alt text to informative images and use empty alt text only for decorative images.'
                : 'No changes required.',
            details: {
                imageCount: images.length,
                affectedCount: missingAlt.length,
                examples: missingAlt.slice(0, 10).map(image => image.src)
            }
        }),
        createResult({
            id: 'image-sources',
            title: 'Image sources',
            status: missingSources.length > 0 ? 'failed' : 'passed',
            severity: missingSources.length > 0 ? 'medium' : 'none',
            message: missingSources.length > 0
                ? `${missingSources.length} image(s) have no source URL.`
                : 'All images have a source URL.',
            recommendation: missingSources.length > 0
                ? 'Provide a valid src or srcset for every image.'
                : 'No changes required.',
            details: {
                imageCount: images.length,
                affectedCount: missingSources.length
            }
        }),
        createResult({
            id: 'image-dimensions',
            title: 'Image dimensions',
            status: missingDimensions.length > 0 ? 'warning' : 'passed',
            severity: missingDimensions.length > 0 ? 'low' : 'none',
            message: missingDimensions.length > 0
                ? `${missingDimensions.length} image(s) do not declare valid width and height attributes.`
                : 'All images declare valid width and height attributes.',
            recommendation: missingDimensions.length > 0
                ? 'Declare intrinsic image dimensions to help browsers reserve layout space.'
                : 'No changes required.',
            details: {
                imageCount: images.length,
                affectedCount: missingDimensions.length
            }
        }),
        createResult({
            id: 'image-loading',
            title: 'Image loading hints',
            status: invalidLoading.length > 0
                ? 'warning'
                : missingLoading.length > 0
                    ? 'warning'
                    : 'passed',
            severity: invalidLoading.length > 0 || missingLoading.length > 0
                ? 'low'
                : 'none',
            message: invalidLoading.length > 0
                ? `${invalidLoading.length} image(s) use an unsupported loading value.`
                : missingLoading.length > 0
                    ? `${missingLoading.length} image(s) do not declare a loading hint.`
                    : 'All images declare a supported loading hint.',
            recommendation: invalidLoading.length > 0 || missingLoading.length > 0
                ? 'Use loading="lazy" for below-the-fold images and avoid delaying the primary above-the-fold image.'
                : 'No changes required.',
            details: {
                imageCount: images.length,
                missingLoadingCount: missingLoading.length,
                invalidLoadingCount: invalidLoading.length
            }
        })
    ];
}

export default analyzeImages;
