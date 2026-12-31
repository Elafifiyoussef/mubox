// Run: node --test --experimental-strip-types src/renderer/features/mubox/lib/run-parts.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as parts from './run-parts.ts';

const { ringArcs, runParts } = parts;

const run = { done: 10, errors: 0, state: 'done', total: 10 };
const sum = (counts: Record<string, number>) => Object.values(counts).reduce((n, c) => n + c, 0);

test('a changed song that still has a card counts once, as to review', () => {
    assert.deepEqual(runParts(run, ['a', 'b', 'b'], ['b', 'c']), {
        changed: 1,
        failed: 0,
        fine: 7,
        left: 0,
        review: 2,
    });
});

test('what a stopped run did not reach is left, what a failed run did not reach is failed', () => {
    assert.equal(runParts({ ...run, done: 4, state: 'stopped' }, [], []).left, 6);
    const failed = runParts({ ...run, done: 4, state: 'failed' }, [], []);
    assert.deepEqual([failed.failed, failed.left, failed.fine], [6, 0, 4]);
});

test('the parts always add up to the run, also when a song counts as done and as an error', () => {
    for (const errors of [0, 2, 12]) {
        for (const state of ['done', 'failed', 'stopped']) {
            const many = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'];
            const counts = runParts({ ...run, errors, state }, many, ['x', 'y']);
            assert.equal(sum(counts), 10);
            assert.ok(Object.values(counts).every((count) => (count as number) >= 0));
        }
    }
});

test('the arcs fill the circle in order, and a small part stays visible', () => {
    const arcs = ringArcs({ changed: 3, failed: 1, fine: 400, left: 0, review: 8 });
    assert.deepEqual(
        arcs.map((arc: { part: string }) => arc.part),
        ['fine', 'changed', 'review', 'failed'],
    );
    assert.ok(arcs.every((arc: { length: number }) => arc.length >= 5));
    const last = arcs[arcs.length - 1];
    assert.ok(Math.abs(last.start + last.length + 2 - 100) < 1e-9);
});

test('one part alone is a full circle, no part is none', () => {
    const none = { changed: 0, failed: 0, fine: 0, left: 0, review: 0 };
    assert.deepEqual(ringArcs({ ...none, fine: 5 }), [{ length: 100, part: 'fine', start: 0 }]);
    assert.deepEqual(ringArcs(none), []);
});
