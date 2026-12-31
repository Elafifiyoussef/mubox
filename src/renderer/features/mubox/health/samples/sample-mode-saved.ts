/**
 * What the sample mode switch saves. No imports on purpose: unit tested with Node's built-in runner
 * (sample-mode-saved.test.ts).
 */

export const SAMPLE_MODE_VERSION = 3;

export const defaultSampleMode = () => ({ enabled: false, scenario: 'done' as const });

/** Before version 3 the switch started on (a test build of Library Health): it starts off once. */
export const migrateSampleMode = <T extends { enabled?: boolean }>(saved: T, version: number): T =>
    version < SAMPLE_MODE_VERSION ? { ...saved, enabled: false } : saved;
