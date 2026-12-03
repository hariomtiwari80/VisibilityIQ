import { load } from 'cheerio';

export function parseHtml(html) {
    if (typeof html !== 'string') {
        throw new TypeError('HTML input must be a string.');
    }

    return load(html);
}
