
import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';

const BLOCKED_SUFFIXES = [
    '.localhost',
    '.local',
    '.internal',
    '.home.arpa',
    '.localdomain'
];

export async function validatePublicHttpUrl(input) {
    let url;

    try {
        const value = input instanceof URL
            ? input.href
            : String(input ?? '').trim();

        if (!value || value.length > 2048) {
            throw new Error('URL is missing or too long.');
        }

        url = new URL(value);
    } catch {
        throw new Error('Please provide a valid website URL.');
    }

    if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('Only HTTP and HTTPS URLs are allowed.');
    }

    if (url.username || url.password) {
        throw new Error('URLs containing credentials are not allowed.');
    }

    if (url.port && !['80', '443'].includes(url.port)) {
        throw new Error('Only standard HTTP and HTTPS ports are allowed.');
    }

    let hostname = url.hostname.toLowerCase();

    // Remove IPv6 brackets for address parsing.
    if (hostname.startsWith('[') && hostname.endsWith(']')) {
        hostname = hostname.slice(1, -1);
    }

    if (
        hostname === 'localhost' ||
        BLOCKED_SUFFIXES.some(suffix => hostname.endsWith(suffix))
    ) {
        throw new Error('Local and private network addresses are not allowed.');
    }

    let addresses = [];

    // Handle URLs containing a literal IP address.
    if (ipaddr.isValid(hostname)) {
        addresses.push(hostname);
    } else {
        // Resolve the hostname before allowing the request.
        try {
            const records = await lookup(hostname, {
                all: true,
                verbatim: true
            });

            addresses = records.map(record => record.address);
        } catch {
            throw new Error('Unable to resolve the website hostname.');
        }
    }

    if (addresses.length === 0) {
        throw new Error('The website hostname has no valid IP addresses.');
    }

    // Reject private, loopback, link-local and reserved addresses.
    for (const address of addresses) {
        if (
            !ipaddr.isValid(address) ||
            ipaddr.process(address).range() !== 'unicast'
        ) {
            throw new Error(
                'The website resolves to a non-public IP address and is blocked.'
            );
        }
    }

    return url;
}

export default validatePublicHttpUrl;
