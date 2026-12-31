// Run: node --test --experimental-strip-types src/main/features/core/local-library/download-check.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import { createDownloadCheck, keepWaiting, MAX_UNANSWERED } from './download-check.ts';

const refused = (status: number) => Object.assign(new Error('refused'), { status });

test('the download check signs in once and keeps that session', async () => {
    let logins = 0;
    const signIn = async () => ++logins;
    const check = createDownloadCheck(async () => [{ state: 'running' }]);
    assert.equal(await check.run(signIn), true);
    assert.equal(await check.run(signIn), true);
    assert.equal(logins, 1);
});

test('a refused session signs in again', async () => {
    let logins = 0;
    let expired = 0;
    const signIn = async () => ++logins;
    const check = createDownloadCheck(async (session: number) => {
        if (session <= expired) throw refused(401);
        return [{ state: 'done' }];
    });
    assert.equal(await check.run(signIn), false);
    expired = 1;
    assert.equal(await check.run(signIn), false);
    assert.equal(logins, 2);
});

test('a check that got no answer says so, and does not say there are no downloads', async () => {
    const check = createDownloadCheck(async () => []);
    assert.equal(
        await check.run(async () => {
            throw refused(429);
        }),
        null,
    );
});

test('forget() makes the next check sign in again', async () => {
    let logins = 0;
    const signIn = async () => ++logins;
    const check = createDownloadCheck(async () => []);
    await check.run(signIn);
    check.forget();
    await check.run(signIn);
    assert.equal(logins, 2);
});

test('waiting to quit: a failed check keeps waiting, but not forever', async () => {
    const answers: (boolean | null)[] = [null, true];
    const wait = keepWaiting(async () => answers.shift() ?? null);
    assert.equal(await wait(), true);
    assert.equal(await wait(), true);
    for (let i = 1; i < MAX_UNANSWERED; i += 1) assert.equal(await wait(), true);
    assert.equal(await wait(), false);
});

test('waiting to quit: stops as soon as the downloads are done', async () => {
    const wait = keepWaiting(async () => false);
    assert.equal(await wait(), false);
});
