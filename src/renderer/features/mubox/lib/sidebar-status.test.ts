// Run: node --test --experimental-strip-types src/renderer/features/mubox/lib/sidebar-status.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as status from './sidebar-status.ts';

const {
    downloaderKind,
    healthKind,
    NEW_WATCH,
    STUCK_MS,
    watchDownloads,
    watchMiss,
    watchRun,
    watchSeen,
} = status;

const downloads = (at: number, extra: object = {}) => ({
    active: true,
    at,
    finished: 5,
    open: false,
    progress: 'a',
    ...extra,
});
const run = (at: number, id: string, state: string, extra: object = {}) => ({
    active: state === 'running',
    at,
    open: false,
    progress: 'a',
    run: { id, state, total: 10 },
    ...extra,
});

test('downloads: working, then done until the page is opened', () => {
    let watch = watchDownloads(NEW_WATCH, downloads(1000));
    assert.equal(downloaderKind(watch, 0, false), 'working');
    watch = watchDownloads(watch, downloads(4000, { active: false, finished: 6 }));
    assert.equal(downloaderKind(watch, 0, false), 'done');
    watch = watchDownloads(watch, downloads(9000, { active: false, finished: 6 }));
    assert.equal(downloaderKind(watch, 0, false), 'done');
    assert.equal(downloaderKind(watchSeen(watch), 0, false), 'idle');
});

test('downloads: nothing to say when they ended on the open page, or all were canceled', () => {
    const watch = watchDownloads(NEW_WATCH, downloads(1000));
    const open = watchDownloads(watch, downloads(4000, { active: false, finished: 6, open: true }));
    assert.equal(downloaderKind(open, 0, false), 'idle');
    const canceled = watchDownloads(watch, downloads(4000, { active: false }));
    assert.equal(downloaderKind(canceled, 0, false), 'idle');
});

test('downloads: songs that need you stay, also after the page was opened', () => {
    const watch = watchDownloads(NEW_WATCH, downloads(1000, { active: false }));
    assert.equal(downloaderKind(watch, 2, false), 'attention');
    assert.equal(downloaderKind(watchSeen(watch), 2, false), 'attention');
});

test('stuck: no song moved for 3 minutes; a moving song or a pause starts over', () => {
    let watch = watchDownloads(NEW_WATCH, downloads(1000));
    let at = 1000;
    const wait = (ms: number, extra: object = {}) => {
        for (const end = at + ms; at < end;) {
            at += 3000;
            watch = watchDownloads(watch, downloads(at, extra));
        }
    };
    wait(STUCK_MS - 3000);
    assert.equal(downloaderKind(watch, 0, false), 'working');
    wait(3000);
    assert.equal(downloaderKind(watch, 0, false), 'stuck');
    wait(3000, { progress: 'b' });
    assert.equal(downloaderKind(watch, 0, false), 'working');
    wait(STUCK_MS * 2, { paused: true, progress: 'b' });
    assert.equal(downloaderKind(watch, 0, true), 'waiting');
    assert.equal(watch.still, 0);
    // paused by hand comes before YouTube's own wait
    assert.equal(downloaderKind(watch, 0, true, true), 'paused');
});

test('stuck: a computer that slept for an hour is not stuck', () => {
    const watch = watchDownloads(watchDownloads(NEW_WATCH, downloads(1000)), downloads(3_600_000));
    assert.equal(downloaderKind(watch, 0, false), 'working');
});

test('stuck: only Spotify lookups waiting, read once a minute, are stuck after about 3 minutes', () => {
    let watch = watchDownloads(NEW_WATCH, downloads(1000));
    for (let at = 61_000; at <= 1000 + STUCK_MS + 60_000; at += 60_000) {
        watch = watchDownloads(watch, downloads(at));
    }
    assert.equal(downloaderKind(watch, 0, false), 'stuck');
});

test('lost: two failed requests in a row, and only after mubox answered once', () => {
    assert.equal(downloaderKind(watchMiss(watchMiss(NEW_WATCH)), 0, false), 'idle');
    const once = watchMiss(watchDownloads(NEW_WATCH, downloads(1000, { active: false })));
    assert.equal(downloaderKind(once, 0, false), 'idle');
    const twice = watchMiss(once);
    assert.equal(downloaderKind(twice, 0, false), 'stuck');
    const opened = watchDownloads(twice, downloads(1000, { active: false, open: true }));
    assert.equal(downloaderKind(opened, 0, false), 'stuck');
    const back = watchDownloads(twice, downloads(9000, { active: false }));
    assert.equal(downloaderKind(back, 0, false), 'idle');
});

test('health: a run that ended is announced as it ended, an old one is not', () => {
    const old = watchRun(NEW_WATCH, run(1000, 'r1', 'done'));
    assert.equal(healthKind(old, 'done'), 'idle');
    for (const [state, kind] of [
        ['done', 'done'],
        ['stopped', 'stopped'],
        ['failed', 'failed'],
    ]) {
        const running = watchRun(old, run(2000, 'r2', 'running'));
        assert.equal(healthKind(running, 'running'), 'working');
        const ended = watchRun(running, run(4000, 'r2', state));
        assert.equal(healthKind(ended, state), kind);
        assert.equal(healthKind(watchSeen(ended), state), 'idle');
        // a run too short to be seen running
        assert.equal(healthKind(watchRun(old, run(4000, 'r2', state)), state), kind);
    }
});

test('health: a run with nothing to check ends without a word, unless it failed', () => {
    const old = watchRun(NEW_WATCH, run(1000, 'r1', 'done'));
    const empty = (state: string) => run(2000, 'r2', state, { run: { id: 'r2', state, total: 0 } });
    assert.equal(healthKind(watchRun(old, empty('done')), 'done'), 'idle');
    assert.equal(healthKind(watchRun(old, empty('failed')), 'failed'), 'failed');
});

test('downloads: songs that finished while it was working make it done', () => {
    let watch = watchDownloads(NEW_WATCH, downloads(1000, { finished: 5 }));
    watch = watchDownloads(watch, downloads(4000, { finished: 8, progress: 'b' }));
    watch = watchDownloads(watch, downloads(7000, { active: false, finished: 8 }));
    assert.equal(downloaderKind(watch, 0, false), 'done');
});

test('health: a running check that stopped answering is stuck', () => {
    const running = watchRun(NEW_WATCH, run(1000, 'r1', 'running'));
    assert.equal(healthKind(running, 'running'), 'working');
    assert.equal(healthKind(watchMiss(watchMiss(running)), 'running'), 'stuck');
});
