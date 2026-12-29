// Run: node --test --experimental-strip-types src/main/features/core/local-library/gateway-rules.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as rules from './gateway-rules.ts';

const {
    decodePath,
    forwardedHeaders,
    isOwnHost,
    isOwnOrigin,
    LOGIN_LIMIT,
    newResetHeader,
    refusal,
    resetEnv,
    resetUserValue,
} = rules;

const PORT = 45130;

test('host: only the gateway address itself', () => {
    assert.equal(isOwnHost('127.0.0.1:45130', PORT), true);
    assert.equal(isOwnHost('localhost:45130', PORT), true);
    assert.equal(isOwnHost('rebind.example.com:45130', PORT), false);
    assert.equal(isOwnHost('127.0.0.1:45131', PORT), false);
    assert.equal(isOwnHost('127.0.0.1', PORT), false);
    assert.equal(isOwnHost(undefined, PORT), false);
});

test('origin: none, or exactly the gateway address', () => {
    assert.equal(isOwnOrigin(undefined, PORT), true);
    assert.equal(isOwnOrigin('http://127.0.0.1:45130', PORT), true);
    assert.equal(isOwnOrigin('http://localhost:45130', PORT), true);
});

test('origin: any other page is foreign', () => {
    for (const origin of [
        'http://localhost:48123',
        'http://127.0.0.1:45131',
        'http://127.0.0.1',
        'https://127.0.0.1:45130',
        'https://other.example',
        'http://127.0.0.1:45130.other.example',
        'http://127.0.0.1:45130/',
        'null',
        '',
    ]) {
        assert.equal(isOwnOrigin(origin, PORT), false, origin);
    }
});

test('refusal: foreign host or origin gets 403, the app and plain requests pass', () => {
    const own = { host: '127.0.0.1:45130' };
    assert.equal(refusal(own, PORT), null);
    assert.equal(refusal({ ...own, origin: 'http://127.0.0.1:45130' }, PORT), null);
    assert.equal(refusal({ ...own, origin: 'http://localhost:48123' }, PORT), 403);
    assert.equal(refusal({ host: 'other.example:45130' }, PORT), 403);
    assert.equal(refusal({}, PORT), 403);
});

test('forwarded headers: Remote-User never passes, in any spelling', () => {
    const headers = {
        accept: 'application/json',
        'remote-user': 'admin',
        remote_user: 'admin',
        'x-nd-authorization': 'Bearer abc',
    };
    assert.deepEqual(forwardedHeaders(headers, null), {
        accept: 'application/json',
        'x-nd-authorization': 'Bearer abc',
    });
    assert.deepEqual(forwardedHeaders({ 'REMOTE-USER': 'admin', Remote_User: 'admin' }, null), {});
});

test('forwarded headers: the reset header and client address headers never pass', () => {
    const name = 'X-Mubox-Reset-0123abcd';
    const headers = {
        host: '127.0.0.1:45130',
        'true-client-ip': '10.0.0.1',
        'x-forwarded-for': '10.0.0.1',
        'x-mubox-reset-0123abcd': 'admin',
        'x-real-ip': '10.0.0.1',
        x_mubox_reset_0123abcd: 'admin',
    };
    assert.deepEqual(forwardedHeaders(headers, name), { host: '127.0.0.1:45130' });
});

test('forwarded headers: the input is left unchanged', () => {
    const headers = { 'remote-user': 'admin' };
    forwardedHeaders(headers, null);
    assert.deepEqual(headers, { 'remote-user': 'admin' });
});

test('path: decoded, or null when it cannot be decoded', () => {
    assert.equal(decodePath('/assets/a%20b.js'), '/assets/a b.js');
    assert.equal(decodePath('/index.html'), '/index.html');
    assert.equal(decodePath('/%'), null);
    assert.equal(decodePath('/%E0%A4%A'), null);
});

test('reset header: a new random name each time, never Remote-User', () => {
    const first = newResetHeader();
    const second = newResetHeader();
    assert.notEqual(first, second);
    assert.match(first, /^X-Mubox-[0-9a-f]{32}$/);
    assert.notEqual(first.toLowerCase(), 'remote-user');
});

test('reset user value: the name as UTF-8 bytes, as Navidrome reads the header', () => {
    for (const name of ['admin', 'José', 'يوسف', '用户']) {
        const value = resetUserValue(name);
        assert.match(value, /^[\x20-\xff]+$/);
        assert.equal(Buffer.from(value, 'latin1').toString('utf8'), name);
    }
    assert.equal(resetUserValue('admin'), 'admin');
});

test('reset env: Navidrome 0.64.2 names for the trusted source and the header', () => {
    assert.deepEqual(resetEnv('X-Mubox-abc'), {
        ND_EXTAUTH_TRUSTEDSOURCES: '127.0.0.1/32',
        ND_EXTAUTH_USERHEADER: 'X-Mubox-abc',
    });
});

test('login limit: on, and well above what the app itself needs', () => {
    const limit = Number(LOGIN_LIMIT.ND_AUTHREQUESTLIMIT);
    const seconds = Number(LOGIN_LIMIT.ND_AUTHWINDOWLENGTH.replace(/s$/, ''));
    assert.ok(limit > 0);
    // the app: one login every 5 s (download check) plus a few at each start
    const appNeeds = seconds / 5 + 6;
    assert.ok(limit >= 3 * appNeeds, `${limit} in ${seconds}s`);
    assert.ok(limit / seconds <= 1, 'at most one login a second');
});
