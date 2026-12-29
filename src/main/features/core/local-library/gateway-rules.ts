/**
 * Which requests the gateway answers and what it passes on, and how Navidrome is set up for a
 * password reset. No Electron import, so it runs under Node's test runner (gateway-rules.test.ts).
 */
import type { IncomingHttpHeaders } from 'http';

import { randomBytes } from 'crypto';

const ownAddresses = (port: number) => [`127.0.0.1:${port}`, `localhost:${port}`];

export const isOwnHost = (host: string | undefined, port: number) =>
    !!host && ownAddresses(port).includes(host);

/** No Origin (covers, streams, the app's own pages) or the gateway's own address. */
export const isOwnOrigin = (origin: string | undefined, port: number) =>
    origin === undefined || ownAddresses(port).some((address) => origin === `http://${address}`);

export const refusal = (headers: IncomingHttpHeaders, port: number): 403 | null =>
    isOwnHost(headers.host, port) && isOwnOrigin(headers.origin, port) ? null : 403;

const plain = (name: string) => name.toLowerCase().replace(/_/g, '-');

const NEVER_FORWARDED = ['remote-user', 'true-client-ip', 'x-forwarded-for', 'x-real-ip'];

export const forwardedHeaders = (
    headers: IncomingHttpHeaders,
    resetHeader: null | string,
): IncomingHttpHeaders => {
    const dropped = resetHeader ? [...NEVER_FORWARDED, plain(resetHeader)] : NEVER_FORWARDED;
    return Object.fromEntries(
        Object.entries(headers).filter(([name]) => !dropped.includes(plain(name))),
    );
};

export const decodePath = (urlPath: string): null | string => {
    try {
        return decodeURIComponent(urlPath);
    } catch {
        return null;
    }
};

export const newResetHeader = () => `X-Mubox-${randomBytes(16).toString('hex')}`;

/** fetch sends a header value one byte per character (none above 255); Navidrome reads UTF-8. */
export const resetUserValue = (name: string) => Buffer.from(name, 'utf8').toString('latin1');

/** Only while a lost password is reset: this PC may name the user in `header`. */
export const resetEnv = (header: string) => ({
    ND_EXTAUTH_TRUSTEDSOURCES: '127.0.0.1/32',
    ND_EXTAUTH_USERHEADER: header,
});

/**
 * Every login from this PC shares one count: the download check signs in every 5 s (12 a minute)
 * and each start a few times more.
 */
export const LOGIN_LIMIT = {
    ND_AUTHREQUESTLIMIT: '60',
    ND_AUTHWINDOWLENGTH: '60s',
};
