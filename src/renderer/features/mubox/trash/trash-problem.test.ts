// Run: node --test --experimental-strip-types src/renderer/features/mubox/trash/trash-problem.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import { restoreReasons, trashProblem } from './trash-problem.ts';

test('trashProblem: files that cannot be told apart get their own badge, not "File gone"', () => {
    assert.equal(trashProblem({ in_library: false, problem: 'unsure' }), 'unsure');
    assert.equal(trashProblem({ in_library: true, problem: 'again' }), 'again');
    assert.equal(trashProblem({ in_library: false, problem: 'gone' }), 'gone');
});

test('trashProblem: an answer without the field falls back to in_library', () => {
    assert.equal(trashProblem({ in_library: true }), 'again');
    assert.equal(trashProblem({ in_library: false }), 'gone');
});

test('restoreReasons: every different reason is shown, each one once', () => {
    const failed = [
        { error: 'The trashed file is gone.' },
        { error: "Can't tell which of these files is the song" },
        { error: 'The trashed file is gone.' },
    ];
    assert.equal(
        restoreReasons(failed),
        "The trashed file is gone. Can't tell which of these files is the song",
    );
    assert.equal(restoreReasons([{ error: 'Not in the trash' }]), 'Not in the trash');
});
