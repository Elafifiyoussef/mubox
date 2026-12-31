// Run: node --test --experimental-strip-types src/renderer/features/mubox/lib/queue.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
    batchCounts,
    batchStart,
    buildFinds,
    buildSelection,
    entriesToDownload,
    estimateEta,
    estimateSecondsPerTrack,
    lookupsMovedOn,
    recentClearMark,
    // @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
} from './queue.ts';

const job = (id: number, state: string, updated = 0) => ({ id, state: state as never, updated });

test('estimateSecondsPerTrack needs data and ignores long idle gaps', () => {
    assert.equal(estimateSecondsPerTrack([job(1, 'done', 100), job(2, 'done', 110)]), null);

    const times = [1000, 990, 980, 970, 100]; // the last gap (870 s) is idle time
    const jobs = times.map((t, i) => job(i, 'done', t));
    assert.equal(estimateSecondsPerTrack(jobs), 10);
});

test('estimateSecondsPerTrack uses the median, not the mean', () => {
    const times = [1000, 995, 990, 985, 880]; // gaps 5, 5, 5, 105
    assert.equal(estimateSecondsPerTrack(times.map((t, i) => job(i, 'done', t))), 5);
});

test('estimateEta', () => {
    assert.equal(estimateEta(5, null), null);
    assert.equal(estimateEta(0, 10), null);
    assert.deepEqual(estimateEta(3, 10), { unit: 'under-a-minute' });
    assert.deepEqual(estimateEta(30, 10), { minutes: 5, unit: 'minutes' });
    assert.deepEqual(estimateEta(400, 10), { hours: 1, minutes: 7, unit: 'hours' });
});

test('buildSelection: videos, playlist entries with context, skips and unchecked entries', () => {
    const items = [
        {
            kind: 'video' as const,
            playlist_id: null,
            selected: true,
            status: 'ok',
            title: 'Song',
            video_id: 'aaaaaaaaaaa',
        },
        {
            kind: 'video' as const,
            playlist_id: null,
            selected: false,
            status: 'ok',
            title: 'No',
            video_id: 'bbbbbbbbbbb',
        },
        {
            kind: 'video' as const,
            playlist_id: null,
            selected: true,
            status: 'invalid',
            title: 'Bad',
            video_id: null,
        },
        {
            entries: [
                { id: 'ccccccccccc', position: 1, selected: true, title: 'One' },
                { id: 'ddddddddddd', position: 2, selected: false, title: 'Two' },
                {
                    id: 'eeeeeeeeeee',
                    position: 3,
                    selected: true,
                    skip: 'Private video',
                    title: 'Three',
                },
                { id: null, position: 4, selected: true, title: 'Four' },
            ],
            kind: 'playlist' as const,
            playlist_id: 'OLAK5uy_x',
            selected: true,
            status: 'ok',
            title: 'Album',
            video_id: null,
        },
    ];

    assert.deepEqual(buildSelection(items), [
        { title: 'Song', video_id: 'aaaaaaaaaaa' },
        {
            playlist_id: 'OLAK5uy_x',
            playlist_title: 'Album',
            position: 1,
            title: 'One',
            video_id: 'ccccccccccc',
        },
    ]);
});

test('entriesToDownload: the picked songs, or the whole list; never the owned ones', () => {
    const entries = [
        { id: 'a', in_library: true, position: 1, selected: false, title: 'Owned' },
        { id: 'b', position: 2, selected: false, title: 'New' },
        { id: 'c', position: 3, selected: false, skip: 'Deleted video', title: 'Gone' },
        { id: null, position: 4, selected: false, title: 'No id' },
        { id: 'e', position: 5, selected: false, title: 'Other' },
    ];
    const ids = (list: { id: null | string }[]) => list.map((e) => e.id);
    assert.deepEqual(ids(entriesToDownload(entries)), ['b', 'e']);
    const picked = entries.map((e) => ({ ...e, selected: e.id === 'e' || e.id === 'a' }));
    assert.deepEqual(ids(entriesToDownload(picked)), ['e']);
});

test('buildSelection: a video already in the library is left out', () => {
    const video = {
        in_library: true,
        kind: 'video' as const,
        playlist_id: null,
        selected: true,
        status: 'ok',
        title: 'Song',
        video_id: 'aaaaaaaaaaa',
    };
    assert.deepEqual(buildSelection([video]), []);
});

test('buildSelection: an album link also sends its owned songs, any other list does not', () => {
    const list = (album: boolean) => ({
        album,
        entries: [
            { id: 'aaaaaaaaaaa', in_library: true, position: 1, selected: false, title: 'A' },
            { id: 'bbbbbbbbbbb', position: 2, selected: false, title: 'B' },
        ],
        kind: 'playlist' as const,
        playlist_id: 'x',
        selected: true,
        status: 'ok',
        title: 'List',
        video_id: null,
    });
    assert.deepEqual(
        buildSelection([list(false)]).map((s) => s.video_id),
        ['bbbbbbbbbbb'],
    );
    // mubox skips the owned song and gives it the album's track number
    assert.deepEqual(
        buildSelection([list(true)]).map((s) => s.video_id),
        ['aaaaaaaaaaa', 'bbbbbbbbbbb'],
    );
});

test('recentClearMark: newest finish among done and skipped jobs only, 0 when none', () => {
    const copy = { ...job(4, 'skipped', 90), error: 'added as a copy in Album' };
    const jobs = [
        job(1, 'done', 50),
        job(2, 'running', 200),
        job(3, 'failed', 150),
        copy,
        job(5, 'done', 70),
    ];
    assert.equal(recentClearMark(jobs), 90);
    assert.equal(recentClearMark([job(1, 'queued', 10), job(2, 'skipped', 20)]), 20);
    assert.equal(recentClearMark([job(1, 'queued', 10), job(3, 'failed', 30)]), 0);
    assert.equal(recentClearMark([]), 0);
});

test('buildFinds: chosen songs of Spotify links, never in the YouTube selection (ADR-0014)', () => {
    const spotify = {
        canonical: 'https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy',
        entries: [
            {
                artists: ['Kenshi Yonezu'],
                duration: 255,
                id: null,
                position: 1,
                selected: true,
                spotify_id: 'a'.repeat(22),
                title: 'Lemon',
            },
            {
                artists: ['X'],
                id: null,
                position: 2,
                selected: false,
                spotify_id: 'b'.repeat(22),
                title: 'Off',
            },
        ],
        kind: 'spotify' as const,
        playlist_id: null,
        selected: true,
        spotify_type: 'album',
        status: 'ok',
        title: 'STRAY SHEEP',
        video_id: null,
    };
    const video = {
        kind: 'video' as const,
        playlist_id: null,
        selected: true,
        status: 'ok',
        title: 'T',
        video_id: 'dQw4w9WgXcQ',
    };

    assert.deepEqual(buildFinds([spotify, video]), [
        {
            artists: ['Kenshi Yonezu'],
            duration: 255,
            position: 1,
            source_title: 'STRAY SHEEP',
            source_type: 'album',
            source_url: 'https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy',
            spotify_id: 'a'.repeat(22),
            title: 'Lemon',
        },
    ]);
    assert.deepEqual(buildSelection([spotify, video]), [{ title: 'T', video_id: 'dQw4w9WgXcQ' }]);
    assert.deepEqual(buildFinds([{ ...spotify, selected: false }]), []);
    // nothing picked: the whole list, like a YouTube playlist
    const none = { ...spotify, entries: spotify.entries.map((e) => ({ ...e, selected: false })) };
    assert.deepEqual(
        buildFinds([none]).map((f) => f.title),
        ['Lemon', 'Off'],
    );
});

test('batchCounts: the open songs, plus what finished since the oldest of them', () => {
    const jobs = [
        { created: 50, state: 'done' as const },
        { created: 100, state: 'done' as const },
        { created: 101, state: 'skipped' as const },
        { created: 102, state: 'running' as const },
        { created: 103, state: 'queued' as const },
        { created: 104, state: 'failed' as const },
    ];
    const finds = [
        { created: 99, state: 'needs_check' },
        { created: 105, state: 'not_found' },
        { created: 106, state: 'queued' },
        { created: 98, state: 'found' },
    ];
    assert.deepEqual(batchCounts(jobs, finds), {
        canceled: 0,
        done: 2,
        failed: 2,
        toCheck: 1,
        waiting: 3,
    });
    // Download pressed earlier than the oldest open song: what finished since then counts too
    assert.equal(batchCounts(jobs, finds, 40).done, 3);
    // canceled by hand is part of failed, and told apart
    const canceled = batchCounts([{ created: 100, state: 'canceled' as const }], []);
    assert.deepEqual([canceled.failed, canceled.canceled], [1, 1]);
});

test('batchCounts: nothing open is an empty batch, unless Download was pressed', () => {
    const jobs = [{ created: 100, state: 'done' as const }];
    assert.deepEqual(batchCounts(jobs, []), {
        canceled: 0,
        done: 0,
        failed: 0,
        toCheck: 0,
        waiting: 0,
    });
    assert.equal(batchCounts(jobs, [], 90).done, 1);
    assert.equal(batchCounts(jobs, [], 110).done, 0);
});

test('batchCounts: Clear finished leaves out what had finished by then', () => {
    const jobs = [
        { created: 100, state: 'done' as const, updated: 120 },
        { created: 101, state: 'done' as const, updated: 140 },
    ];
    assert.equal(batchCounts(jobs, [], 90).done, 2);
    assert.equal(batchCounts(jobs, [], 90, 130).done, 1);
    assert.equal(batchStart(jobs, [], 0), Infinity);
    assert.equal(batchStart([...jobs, { created: 95, state: 'queued' as const }], [], 99), 95);
});

test('lookupsMovedOn: songs that may have become downloads since the last read', () => {
    // one more found: it is a download now
    assert.equal(lookupsMovedOn({ found: 8, running: 1 }, { found: 9 }), true);
    // fewer waiting, as when finished lookups were cleared in the same moment one was found
    assert.equal(lookupsMovedOn({ found: 1, queued: 2 }, { found: 1, queued: 1 }), true);
    // nothing moved: the downloads list keeps its own pace
    assert.equal(
        lookupsMovedOn({ found: 2, queued: 3 }, { found: 2, queued: 2, running: 1 }),
        false,
    );
    assert.equal(lookupsMovedOn({ found: 9 }, { found: 9 }), false);
    // the first read of a list with found songs
    assert.equal(lookupsMovedOn(undefined, { found: 9 }), true);
    assert.equal(lookupsMovedOn(undefined, { queued: 9 }), false);
});

test('files added from this PC count for neither the batch nor the speed', () => {
    const files = [1000, 999, 998, 997].map((t, i) => ({ ...job(i, 'done', t), source: 'file' }));
    assert.equal(estimateSecondsPerTrack(files), null);
    const jobs = [
        { created: 1, state: 'queued' as const },
        { created: 2, source: 'file', state: 'done' as const, updated: 3 },
        { created: 2, source: null, state: 'done' as const, updated: 3 },
    ];
    assert.equal(batchCounts(jobs, []).done, 1);
});

test('buildSelection: an album link never sends an owned song that is private or deleted', () => {
    const album = {
        album: true,
        entries: [
            { id: 'aaaaaaaaaaa', in_library: true, position: 1, selected: false, title: 'A' },
            {
                id: 'bbbbbbbbbbb',
                in_library: true,
                position: 2,
                selected: false,
                skip: 'Deleted video',
                title: 'B',
            },
        ],
        kind: 'playlist' as const,
        playlist_id: 'OLAK5uy_x',
        selected: true,
        status: 'ok',
        title: 'Album',
        video_id: null,
    };
    assert.deepEqual(
        buildSelection([album]).map((s) => s.video_id),
        ['aaaaaaaaaaa'],
    );
});

test('buildFinds: the songs of a YouTube list are downloads, never Spotify lookups', () => {
    const list = {
        entries: [{ id: 'ccccccccccc', position: 1, selected: true, title: 'One' }],
        kind: 'playlist' as const,
        playlist_id: 'PLx',
        selected: true,
        status: 'ok',
        title: 'List',
        video_id: null,
    };
    assert.deepEqual(buildFinds([list]), []);
    assert.deepEqual(
        buildSelection([list]).map((s) => s.video_id),
        ['ccccccccccc'],
    );
});

test('batchCounts: a song that finished at the moment of Clear finished stays cleared', () => {
    const jobs = [
        { created: 100, state: 'done' as const, updated: 120 },
        { created: 101, state: 'done' as const, updated: 140 },
    ];
    // the clear mark is the newest finish (recentClearMark)
    assert.equal(batchCounts(jobs, [], 90, 140).done, 0);
});

test('estimateSecondsPerTrack: idle gaps are left out even when there are more of them', () => {
    const times = [3000, 2990, 2980, 2970, 2670, 2370, 2070, 1770]; // gaps 10, 10, 10, then 300 four times
    assert.equal(estimateSecondsPerTrack(times.map((t, i) => job(i, 'done', t))), 10);
});

test('estimateEta: one minute exactly is a minute', () => {
    assert.deepEqual(estimateEta(6, 10), { minutes: 1, unit: 'minutes' });
});
