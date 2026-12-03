
import { validatePublicHttpUrl } from '../utils/url-validation.js';

const TIMEOUT_MS = 10000;
const MAX_RESPONSE_SIZE = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;

const REDIRECT_STATUSES = new Set([
    301, 302, 303, 307, 308
]);

const HTML_CONTENT_TYPES = new Set([
    'text/html',
    'application/xhtml+xml'
]);

async function readHtmlResponse(response) {
    const contentLength = Number(
        response.headers.get('content-length')
    );

    if (
        Number.isFinite(contentLength) &&
        contentLength > MAX_RESPONSE_SIZE
    ) {
        throw new Error('Website response exceeds the 2 MB size limit.');
    }

    if (!response.body) {
        return '';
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
                throw new Error(
                    'Website response exceeds the 2 MB size limit.'
                );
            }

            chunks.push(Buffer.from(value));
        }
    } finally {
        reader.releaseLock();
    }

    return Buffer.concat(chunks).toString('utf8');
}

async function cancelResponse(response) {
    try {
        await response.body?.cancel();
    } catch {
        // Ignore errors while releasing an unused response body.
    }
}

export async function fetchPage(inputUrl) {
    const controller = new AbortController();

    const timeout = setTimeout(() => {
        controller.abort();
    }, TIMEOUT_MS);

    let currentUrl = inputUrl;
    let requestedUrl;
    let redirectCount = 0;

    try {
        while (true) {
            // Validate every destination, including redirects.
            const safeUrl = await validatePublicHttpUrl(currentUrl);

            if (!requestedUrl) {
                requestedUrl = safeUrl.href;
            }

            const response = await fetch(safeUrl, {
                method: 'GET',
                redirect: 'manual',
                signal: controller.signal,
                headers: {
                    'User-Agent': 'VisibilityIQ-Audit/1.0',
                    'Accept': 'text/html,application/xhtml+xml'
                }
            });

            // Handle redirects manually so every destination
            // receives URL and IP validation.
            if (REDIRECT_STATUSES.has(response.status)) {
                const location = response.headers.get('location');

                await cancelResponse(response);

                if (!location) {
                    throw new Error(
                        'Website returned a redirect without a destination.'
                    );
                }

                if (redirectCount >= MAX_REDIRECTS) {
                    throw new Error('Maximum redirect limit exceeded.');
                }

                const nextUrl = new URL(location, safeUrl);

                currentUrl = nextUrl.href;
                redirectCount++;

                continue;
            }

            const contentTypeHeader =
                response.headers.get('content-type') || '';

            const contentType = contentTypeHeader
                .split(';')[0]
                .trim()
                .toLowerCase();

            if (!HTML_CONTENT_TYPES.has(contentType)) {
                await cancelResponse(response);

                throw new Error(
                    `Unsupported content type: ${contentType || 'unknown'}. ` +
                    'Only HTML pages can be analyzed.'
                );
            }

            const html = await readHtmlResponse(response);

            return {
                requestedUrl,
                finalUrl: safeUrl.href,
                statusCode: response.status,
                contentType,
                html,
                fetchedAt: new Date()
            };
        }
    } catch (error) {
        if (controller.signal.aborted) {
            throw new Error(
                `Website request timed out after ${TIMEOUT_MS / 1000} seconds.`
            );
        }

        throw error;
    } finally {
        clearTimeout(timeout);
    }
}

export default fetchPage;
