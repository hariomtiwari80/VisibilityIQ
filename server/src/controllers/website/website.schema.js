import { z } from 'zod';

export function normalizeWebsiteUrl(value) {
    const trimmed = String(value ?? '').trim();
    const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
    const url = new URL(candidate);

    if (
        !['http:', 'https:'].includes(url.protocol) ||
        url.username ||
        url.password ||
        (url.port && !['80', '443'].includes(url.port))
    ) {
        throw new Error('Only credential-free HTTP and HTTPS website URLs are allowed.');
    }

    url.hash = '';

    return url.href;
}

const websiteUrlSchema = z.string()
    .trim()
    .min(1)
    .max(2048)
    .refine(value => {
        try {
            normalizeWebsiteUrl(value);
            return true;
        } catch {
            return false;
        }
    }, 'Enter a valid HTTP or HTTPS website URL.')
    .transform(normalizeWebsiteUrl);

export const createWebsiteSchema = z.object({
    name: z.string().trim().min(1).max(100),
    url: websiteUrlSchema
});
