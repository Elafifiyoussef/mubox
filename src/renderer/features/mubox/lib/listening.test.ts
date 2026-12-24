// Run: node --test --experimental-strip-types src/renderer/features/mubox/lib/listening.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as listening from './listening.ts';

const { createListeningTracker } = listening;

const setup = () => {
    const sent: { event: string; position: number; song_id: string }[] = [];
    const tracker = createListeningTracker(
        (e: { event: string; position: number; song_id: string }) =>
            sent.push({ event: e.event, position: e.position, song_id: e.song_id }),
    );
    let at = 0;
    // the timestamp store as the player drives it: each change gives the new and the old value
    const tick = (sec: number) => {
        if (sec === at) return;
        tracker.progress(sec, at);
        at = sec;
    };
    // the store resets the position to 0, then changes the song
    const next = (song: null | { durationSec: number; id: string }) => {
        tick(0);
        tracker.songChanged(song);
    };
    return { next, sent, tick, tracker };
};

test('listening: a song played to the end is complete', () => {
    const { next, sent, tick } = setup();
    next({ durationSec: 200, id: 'a' });
    for (let s = 1; s <= 199; s += 1) tick(s);
    next({ durationSec: 180, id: 'b' });
    assert.deepEqual(sent.slice(0, 2), [
        { event: 'play', position: 0, song_id: 'a' },
        { event: 'complete', position: 199, song_id: 'a' },
    ]);
});

test('listening: a skip at 60 seconds keeps its position', () => {
    const { next, sent, tick } = setup();
    next({ durationSec: 200, id: 'a' });
    for (let s = 1; s <= 60; s += 1) tick(s);
    next({ durationSec: 180, id: 'b' });
    assert.deepEqual(sent[1], { event: 'skip', position: 60, song_id: 'a' });
});

test('listening: a real seek to 0 still counts', () => {
    const { next, sent, tick, tracker } = setup();
    next({ durationSec: 200, id: 'a' });
    tick(60);
    tick(0); // the seek bar sets the timestamp, then sends the seek
    tracker.seeked(0);
    tick(5);
    next({ durationSec: 180, id: 'b' });
    assert.deepEqual(sent[1], { event: 'skip', position: 5, song_id: 'a' });
});

test('listening: repeat one ends each round as complete', () => {
    const { next, sent, tick, tracker } = setup();
    next({ durationSec: 200, id: 'a' });
    tick(199);
    tick(0);
    tracker.repeated();
    assert.deepEqual(sent, [
        { event: 'play', position: 0, song_id: 'a' },
        { event: 'complete', position: 200, song_id: 'a' },
        { event: 'play', position: 0, song_id: 'a' },
    ]);
});

test('listening: the same song started twice at once is one play', () => {
    const { next, sent } = setup();
    next({ durationSec: 200, id: 'a' });
    next({ durationSec: 200, id: 'a' });
    assert.deepEqual(sent, [{ event: 'play', position: 0, song_id: 'a' }]);
});

test('listening: a song loaded at app start counts once it plays', () => {
    const sent: { event: string; position: number; song_id: string }[] = [];
    let asked = 0;
    const tracker = createListeningTracker(
        (e: { event: string; position: number; song_id: string }) =>
            sent.push({ event: e.event, position: e.position, song_id: e.song_id }),
        () => {
            asked += 1;
            return { durationSec: 200, id: 'a', title: 'Lemon' };
        },
    );
    for (let s = 1; s <= 9; s += 1) tracker.progress(s, s - 1);
    tracker.progress(0, 9);
    tracker.songChanged({ durationSec: 180, id: 'b' });
    assert.deepEqual(sent, [
        { event: 'play', position: 0, song_id: 'a' },
        { event: 'skip', position: 9, song_id: 'a' },
        { event: 'play', position: 0, song_id: 'b' },
    ]);
    assert.equal(asked, 1);
});

test('listening: a song that is not logged is not asked for again on each tick', () => {
    const sent: unknown[] = [];
    let asked = 0;
    const tracker = createListeningTracker(
        (e: unknown) => sent.push(e),
        () => {
            asked += 1;
            return null;
        },
    );
    for (let s = 1; s <= 30; s += 1) tracker.progress(s, s - 1);
    assert.equal(asked, 1);
    assert.deepEqual(sent, []);
});
