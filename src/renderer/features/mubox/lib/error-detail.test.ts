// Run: node --test --experimental-strip-types src/renderer/features/mubox/lib/error-detail.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import { errorDetail } from './error-detail.ts';

test('errorDetail: a plain sentence is shown as it is', () => {
    assert.equal(errorDetail({ detail: 'Not in the trash' }, 'Not Found'), 'Not in the trash');
});

test('errorDetail: a list of refused fields shows their messages, not the status text', () => {
    const detail = [
        { loc: ['body', 'label'], msg: 'String should have at most 120 characters' },
        { loc: ['body', 'ids'], msg: 'Field required' },
    ];
    assert.equal(
        errorDetail({ detail }, 'Unprocessable Entity'),
        'String should have at most 120 characters. Field required',
    );
});

test('errorDetail: anything else falls back to the status text', () => {
    assert.equal(errorDetail(null, 'Bad Gateway'), 'Bad Gateway');
    assert.equal(errorDetail({ detail: [] }, 'Bad Gateway'), 'Bad Gateway');
    assert.equal(errorDetail({ detail: { msg: 'x' } }, 'Bad Gateway'), 'Bad Gateway');
});
