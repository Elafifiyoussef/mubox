// Run: node --test --experimental-strip-types src/renderer/features/local-library/sign-in-again.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as again from './sign-in-again.ts';

const { canSignInAgain, SIGN_IN_AGAIN_MS, signInAgain } = again;

test('signs in again by itself the first time', () => {
    assert.equal(canSignInAgain(null, 1000), true);
});

test('refused again soon after: shows the problem instead of trying in a loop', () => {
    assert.equal(canSignInAgain(1000, 1000), false);
    assert.equal(canSignInAgain(1000, 999 + SIGN_IN_AGAIN_MS), false);
});

test('refused again much later: signs in by itself again', () => {
    assert.equal(canSignInAgain(1000, 1000 + SIGN_IN_AGAIN_MS), true);
});

const run = async (answers: (boolean | Error)[]) => {
    const waits: number[] = [];
    let tries = 0;
    const signIn = async () => {
        const answer = answers[tries++];
        if (answer instanceof Error) throw answer;
        return answer;
    };
    const error = await signInAgain(signIn, async (ms: number) => void waits.push(ms)).then(
        () => null,
        (err: Error) => err.message,
    );
    return { error, tries, waits };
};

test('stops at the first sign-in that works', async () => {
    assert.deepEqual(await run([true]), { error: null, tries: 1, waits: [0] });
    assert.deepEqual(await run([new Error('refused'), true]), {
        error: null,
        tries: 2,
        waits: [0, 2000],
    });
});

test('gives up after three tries with the last error', async () => {
    const refused = [new Error('first'), false, new Error('last')];
    assert.deepEqual(await run(refused), { error: 'last', tries: 3, waits: [0, 2000, 5000] });
});
