// Run: node --test --experimental-strip-types src/renderer/features/mubox/health/samples/sample-mode-saved.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as saved from './sample-mode-saved.ts';

const { defaultSampleMode, migrateSampleMode, SAMPLE_MODE_VERSION } = saved;

test('a new install shows the real Library Health, not sample data', () => {
    assert.equal(defaultSampleMode().enabled, false);
});

test('a switch saved on by an earlier build starts off once', () => {
    assert.deepEqual(migrateSampleMode({ enabled: true, scenario: 'running' }, 2), {
        enabled: false,
        scenario: 'running',
    });
});

test('a switch turned on by hand since stays on', () => {
    const state = { enabled: true, scenario: 'done' };
    assert.equal(migrateSampleMode(state, SAMPLE_MODE_VERSION), state);
});
