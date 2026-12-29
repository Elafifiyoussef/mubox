// Run: node --test --experimental-strip-types src/renderer/features/mubox/lib/activity-items.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
    activityItems,
    alreadyOwned,
    failReason,
    filterItems,
    foundItems,
    itemSources,
    keepSame,
    linkError,
    pickAllFound,
    pickFound,
    recentItems,
    removeFound,
    shortError,
    sortItems,
    startPicks,
    startPicksAfterMore,
    toggleChoice,
    // @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
} from './activity-items.ts';

const job = (id: number, state: string, extra: Record<string, unknown> = {}) => ({
    created: id,
    error: null,
    id,
    playlist_title: null,
    state,
    title: `Job ${id}`,
    updated: id,
    uploader: 'Someone',
    video_id: `video${String(id).padStart(6, '0')}`,
    ...extra,
});

const find = (id: number, state: string, extra: Record<string, unknown> = {}) => ({
    artists: 'Artist',
    created: id,
    duration: 200,
    id,
    source_title: 'Road trip',
    state,
    title: `Find ${id}`,
    updated: id,
    video_id: null,
    ...extra,
});

test('activityItems: what is open, downloads and Spotify songs alike; done songs are not in it', () => {
    const items = activityItems(
        [
            job(1, 'done'),
            job(2, 'running'),
            job(3, 'failed'),
            job(4, 'canceled'),
            job(5, 'skipped'),
        ],
        [find(6, 'needs_check'), find(7, 'found'), find(8, 'not_found'), find(9, 'queued')],
    );
    assert.deepEqual(
        items.map((item: { key: string; status: string }) => [item.key, item.status]),
        [
            ['job-2', 'progress'],
            ['job-3', 'failed'],
            ['job-4', 'failed'],
            ['find-6', 'check'],
            ['find-8', 'failed'],
            ['find-9', 'progress'],
        ],
    );
    const [first] = items;
    assert.equal(first.title, 'Job 2');
    assert.equal(first.videoId, 'video000002');
});

test("activityItems: the batch's finished songs stay until Clear finished", () => {
    const jobs = [
        job(1, 'done'),
        job(5, 'done'),
        job(6, 'skipped', { updated: 9 }),
        job(7, 'running'),
    ];
    const keys = (batch: { cleared: number; start: number }) =>
        activityItems(jobs, [], batch).map((item: { key: string }) => item.key);
    // the batch began at 5: the song done before it is not in it
    assert.deepEqual(keys({ cleared: 0, start: 5 }), ['job-5', 'job-6', 'job-7']);
    // Clear finished at 6: what had finished by then goes, what finished later stays
    assert.deepEqual(keys({ cleared: 6, start: 5 }), ['job-6', 'job-7']);
    // a song already in the library has its own status, for the filter
    const statuses = activityItems(jobs, [], { cleared: 0, start: 5 }).map(
        (item: { status: string }) => item.status,
    );
    assert.deepEqual(statuses, ['done', 'owned', 'progress']);
});

test('keepSame: an item that did not change keeps its object', () => {
    interface Spot {
        item: number;
        picked: boolean;
    }
    interface Row {
        found: null | Spot;
        job: object;
        key: string;
        title: string;
    }
    const shared = { id: 1 };
    const a: Row = { found: { item: 0, picked: false }, job: shared, key: 'a', title: 'A' };
    const b: Row = { found: null, job: shared, key: 'b', title: 'B' };
    const previous = new Map<string, Row>([
        ['a', a],
        ['b', b],
    ]);
    const next = keepSame(previous, [
        { ...a, found: { item: 0, picked: false } },
        { ...b, title: 'B2' },
    ]);
    assert.equal(next[0], a);
    assert.notEqual(next[1], b);
    assert.equal(next[1].title, 'B2');
});

test("activityItems: a download found from a Spotify song keeps that song's artists and length", () => {
    const [looked, plain] = activityItems(
        [job(1, 'queued', { uploader: null }), job(2, 'running')],
        [find(3, 'found', { job_id: 1 })],
    );
    assert.deepEqual([looked.artist, looked.duration], ['Artist', 200]);
    assert.deepEqual([plain.artist, plain.duration], ['Someone', null]);
});

test('recentItems: downloaded songs and copies after the Clear all mark, not songs already in the library', () => {
    const jobs = [
        job(1, 'done'),
        job(2, 'skipped', { error: 'Already in library · added as a copy to X' }),
        job(3, 'skipped', { error: 'Already in library' }),
        job(4, 'failed'),
    ];
    assert.deepEqual(
        recentItems(jobs).map((item: { key: string }) => item.key),
        ['job-1', 'job-2'],
    );
    assert.deepEqual(
        recentItems(jobs, 1).map((item: { key: string }) => item.key),
        ['job-2'],
    );
    assert.equal(alreadyOwned(jobs[2]), true);
    assert.equal(alreadyOwned(jobs[1]), false);
    const moved = { error: 'Already in library · moved to “A”, which ranks above its old album' };
    assert.equal(alreadyOwned({ ...moved, state: 'skipped' }), false);
});

test('sortItems: newest first by default, and every order breaks ties newest first', () => {
    const items = [
        {
            artist: 'b',
            created: 1,
            source: 'Y',
            status: 'failed' as const,
            title: 'beta',
            updated: 1,
        },
        {
            artist: 'a',
            created: 2,
            source: 'X',
            status: 'progress' as const,
            title: 'alpha',
            updated: 2,
        },
        {
            artist: 'a',
            created: 3,
            source: 'X',
            status: 'check' as const,
            title: 'gamma',
            updated: 3,
        },
    ];
    const titles = (key: 'artist' | 'name' | 'newest' | 'oldest' | 'source' | 'status') =>
        sortItems(items, key).map((item: { title: string }) => item.title);
    assert.deepEqual(titles('newest'), ['gamma', 'alpha', 'beta']);
    assert.deepEqual(titles('oldest'), ['beta', 'alpha', 'gamma']);
    assert.deepEqual(titles('name'), ['alpha', 'beta', 'gamma']);
    assert.deepEqual(titles('artist'), ['gamma', 'alpha', 'beta']);
    assert.deepEqual(titles('source'), ['gamma', 'alpha', 'beta']);
    assert.deepEqual(titles('status'), ['gamma', 'beta', 'alpha']);
});

test('sortItems by status: what needs you first, then each link together in its order', () => {
    const item = (
        title: string,
        status: 'check' | 'done' | 'failed' | 'found' | 'owned' | 'progress',
        source: null | string,
        position: null | number,
    ) => ({
        artist: null as null | string,
        created: 1,
        position,
        source,
        status,
        title,
        updated: 1,
    });
    const items = [
        item('done', 'done', null, null),
        item('b2', 'progress', 'B', 2),
        item('a3', 'progress', 'A', 3),
        item('owned', 'owned', null, null),
        item('found', 'found', null, null),
        item('b1', 'progress', 'B', 1),
        item('failed', 'failed', null, null),
        item('pick', 'check', null, null),
        item('a1', 'progress', 'A', 1),
    ];
    assert.deepEqual(
        sortItems(items, 'status').map((i: { title: string }) => i.title),
        ['pick', 'failed', 'a1', 'a3', 'b1', 'b2', 'found', 'owned', 'done'],
    );
});

test('filterItems and itemSources: by status and by album or playlist', () => {
    const items = [
        { source: 'Road trip', status: 'failed' as const },
        { source: null, status: 'progress' as const },
        { source: 'Album', status: 'check' as const },
    ];
    assert.equal(filterItems(items).length, 3);
    assert.deepEqual(filterItems(items, ['failed', 'check']), [items[0], items[2]]);
    assert.deepEqual(filterItems(items, [], ['']), [items[1]]);
    assert.deepEqual(itemSources(items), ['Album', 'Road trip', '']);
});

test('shortError: the raw message for the details, first line only', () => {
    const removed =
        'ERROR: [youtube] YNNzBQGgPFQ: Video unavailable. This video is no longer available\nmore';
    assert.equal(
        shortError(removed),
        '[youtube] YNNzBQGgPFQ: Video unavailable. This video is no longer available',
    );
    assert.equal(shortError('x'.repeat(500)).length, 200);
    assert.equal(shortError(null), '');
});

test('linkError: a plain reason, or mubox own message when it is already plain', () => {
    assert.equal(
        linkError('[youtube] YNNzBQGgPFQ: Video unavailable. This video is no longer available'),
        'unavailable',
    );
    assert.equal(linkError('<urlopen error [Errno 11001] getaddrinfo failed>'), 'network');
    assert.equal(linkError('[youtube] abc: some new yt-dlp message'), 'unknown');
    assert.equal(linkError('ERROR: something odd'), 'unknown');
    assert.equal(linkError('No songs at this link'), null);
    assert.equal(linkError(null), 'unknown');
});

test('linkError: a list or Spotify song that is not there says so for its kind', () => {
    const missing = '[youtube:tab] PL000: The playlist does not exist.';
    assert.equal(linkError(missing, 'playlist'), 'playlistGone');
    assert.equal(linkError(missing, 'mix'), 'playlistGone');
    assert.equal(
        linkError("Spotify's page had no song list mubox can read", 'playlist'),
        'playlistGone',
    );
    assert.equal(linkError('No songs at this link', 'album'), 'albumGone');
    assert.equal(linkError('Spotify has no public item at this link', 'song'), 'songGone');
    assert.equal(
        linkError('<urlopen error [Errno 11001] getaddrinfo failed>', 'playlist'),
        'network',
    );
    assert.equal(linkError('No songs from song 50 on', 'playlist'), null);
    assert.equal(linkError('[youtube] abc: Video unavailable', 'video'), 'unavailable');
});

type Checked = Parameters<typeof pickAllFound>[0][number];
type Ref = Parameters<typeof pickFound>[1];
type Similar = { artist: string; title: string; video_id: string };

const entry = (
    position: number,
    extra: { in_library?: boolean; similar?: Similar; skip?: string } = {},
) => ({
    id: `vid${String(position).padStart(8, '0')}`,
    position,
    selected: false,
    title: `Song ${position}`,
    uploader: 'Band',
    ...extra,
});

const results = (): Checked[] => [
    {
        kind: 'video',
        selected: true,
        status: 'ok',
        title: 'One video',
        uploader: 'Me',
        video_id: 'videoAAAAAA',
    },
    {
        entries: [
            entry(1),
            entry(2),
            entry(3, { in_library: true }),
            entry(4, { skip: 'Private video' }),
        ],
        kind: 'playlist',
        more: true,
        selected: true,
        status: 'ok',
        title: 'Road trip',
        video_id: null,
    },
];

const refs = (checked: Checked[]) => foundItems(checked).map((item) => item.found as Ref);
const picks = (checked: Checked[]) =>
    foundItems(checked).map((item) => [item.key, item.found?.picked, item.found?.owned]);
const selected = (checked: Checked[]) =>
    (checked[1].entries ?? []).map((e: { selected: boolean }) => e.selected);

test('foundItems: a video and the songs of a list, picked as they will download', () => {
    assert.deepEqual(picks(results()), [
        ['found-0', true, false],
        ['found-1-1', true, false],
        ['found-1-2', true, false],
        ['found-1-3', false, true],
    ]);
    const [, song] = foundItems(results());
    assert.equal(song.source, 'Road trip');
    assert.equal(song.status, 'found');
    assert.equal(song.found?.more, true);
});

test('foundItems: a video already in the library is marked and never picked', () => {
    const checked = results();
    checked[0] = { ...checked[0], in_library: true };
    const [video] = foundItems(pickAllFound(checked, true));
    assert.equal(video.status, 'owned');
    assert.deepEqual([video.found?.owned, video.found?.picked], [true, false]);
});

test('pickFound: one song off picks the rest one by one; all back on is the whole list again', () => {
    const checked = results();
    const [, first, second] = refs(checked);
    const off = pickFound(checked, first, false);
    assert.deepEqual(
        picks(off).map((p) => p[1]),
        [true, false, true, false],
    );
    assert.deepEqual(selected(off), [false, true, false, false]);
    const none = pickFound(off, second, false);
    assert.equal(none[1].selected, false);
    const back = pickFound(pickFound(none, first, true), second, true);
    assert.equal(back[1].selected, true);
    assert.deepEqual(selected(back), [false, false, false, false]);
});

test('toggleChoice: ticks and unticks one; nothing ticked is allowed (and shows everything)', () => {
    assert.deepEqual(toggleChoice([], 'b'), ['b']);
    assert.deepEqual(toggleChoice(['a', 'b'], 'b'), ['a']);
    assert.deepEqual(toggleChoice(['a'], 'a'), []);
});

test('failReason: a few plain words for what went wrong, never the raw message', () => {
    assert.equal(failReason('ERROR: [youtube] abc: Video unavailable'), 'unavailable');
    assert.equal(
        failReason('ERROR: [youtube] abc: Private video. Sign in if you have access'),
        'private',
    );
    assert.equal(
        failReason('Sign in to confirm your age. This video may be inappropriate'),
        'ageLimit',
    );
    assert.equal(
        failReason('The uploader has not made this video available in your country'),
        'region',
    );
    assert.equal(
        failReason('Video unavailable. This video is not available in your country'),
        'region',
    );
    assert.equal(failReason('HTTP Error 429: Too Many Requests'), 'busy');
    assert.equal(failReason("Sign in to confirm you're not a bot"), 'busy');
    assert.equal(failReason('<urlopen error [Errno 11001] getaddrinfo failed>'), 'network');
    assert.equal(failReason('HTTP Error 503: Service Unavailable'), 'server');
    assert.equal(failReason('[Errno 28] No space left on device'), 'diskFull');
    assert.equal(failReason('Nothing on YouTube or YouTube Music'), 'notFound');
    assert.equal(failReason(null, 'not_found'), 'notFound');
    assert.equal(failReason('something odd happened'), 'unknown');
    assert.equal(failReason(''), 'unknown');
});

test('pickAllFound and removeFound', () => {
    const none = pickAllFound(results(), false);
    assert.deepEqual(
        picks(none).map((p) => p[1]),
        [false, false, false, false],
    );
    const [video, first] = refs(results());
    assert.equal(removeFound(results(), video).length, 1);
    const fewer = removeFound(results(), first);
    assert.deepEqual(
        (fewer[1].entries ?? []).map((e: { position: number }) => e.position),
        [2, 3, 4],
    );
    assert.equal(removeFound(results(), first, true).length, 1);
});

test('files added from this PC are in Recently downloaded, not in Activity', () => {
    const jobs = [job(5, 'done', { source: 'file' }), job(6, 'done')];
    const shown = activityItems(jobs, [], { cleared: 0, start: 1 });
    assert.deepEqual(
        shown.map((item) => item.key),
        ['job-6'],
    );
    assert.equal(recentItems(jobs).length, 2);
});

const similar: Similar = { artist: 'Band', title: 'Song 2', video_id: 'otherUpload' };
const listed = (extra: Partial<Checked>, ...entries: ReturnType<typeof entry>[]): Checked => ({
    ...results()[1],
    entries,
    ...extra,
});
const pickedIn = (item: Checked) => foundItems([item]).map((found) => found.found?.picked);

test('startPicks: a song the library has from another upload is noted and starts unpicked', () => {
    const list = startPicks(listed({}, entry(1), entry(2, { similar }), entry(3)));
    assert.deepEqual(pickedIn(list), [true, false, true]);
    assert.deepEqual(foundItems([list])[1].found?.similar, similar);
    assert.equal(foundItems([{ ...results()[0], duration: 210 }])[0].duration, 210);
    assert.equal(foundItems([list])[1].found?.owned, false);
    const [, second] = foundItems([list]);
    const [on] = pickFound([list], second.found as Ref, true);
    assert.deepEqual(pickedIn(on), [true, true, true]);
    const video = startPicks({ ...results()[0], similar });
    assert.deepEqual(pickedIn(video), [false]);
});

test('startPicks: nothing is picked when every song is one of those; an album keeps all its songs', () => {
    const songs = [entry(1, { similar }), entry(2, { similar })];
    assert.deepEqual(pickedIn(startPicks(listed({}, ...songs))), [false, false]);
    assert.deepEqual(pickedIn(startPicks(listed({ album: true }, ...songs))), [true, true]);
    const plain = listed({}, entry(1), entry(2));
    assert.equal(startPicks(plain), plain);
});

test('startPicksAfterMore: later songs start like the first ones, until you change the picks', () => {
    const more = (item: Checked, ...entries: ReturnType<typeof entry>[]): Checked => ({
        ...item,
        entries: [...(item.entries ?? []), ...entries],
    });
    const next = [entry(3), entry(4, { similar })];
    const whole = startPicks(listed({}, entry(1), entry(2)));
    assert.deepEqual(pickedIn(startPicksAfterMore(whole, more(whole, ...next))), [
        true,
        true,
        true,
        false,
    ]);
    const noted = startPicks(listed({}, entry(1), entry(2, { similar })));
    assert.deepEqual(pickedIn(startPicksAfterMore(noted, more(noted, ...next))), [
        true,
        false,
        true,
        false,
    ]);
    const [, second] = foundItems([noted]);
    const [changed] = pickFound([noted], second.found as Ref, true);
    const after = more(changed, ...next);
    assert.equal(startPicksAfterMore(changed, after), after);
});

test('removeFound: taking out the only picked song leaves the list unpicked, not the whole list picked', () => {
    const noted = startPicks(listed({}, entry(1), entry(2, { similar }), entry(3, { similar })));
    assert.deepEqual(pickedIn(noted), [true, false, false]);
    const [first] = foundItems([noted]);
    const [left] = removeFound([noted], first.found as Ref);
    assert.deepEqual(pickedIn(left), [false, false]);

    const [, a] = refs(results());
    const one = pickFound(pickFound(results(), a, false), refs(results())[2], false);
    const [, b] = refs(one);
    const only = pickFound(one, b, true);
    assert.deepEqual(selected(only), [true, false, false, false]);
    const after = removeFound(only, refs(only)[1]);
    assert.deepEqual(
        foundItems(after).map((item) => item.found?.picked),
        [true, false, false],
    );
});

test('activityItems: a song that finished at the moment of Clear finished stays cleared', () => {
    const jobs = [job(5, 'done'), job(6, 'skipped', { updated: 9 }), job(7, 'running')];
    const keys = activityItems(jobs, [], { cleared: 9, start: 5 }).map(
        (item: { key: string }) => item.key,
    );
    assert.deepEqual(keys, ['job-7']);
});

test('PB-1: three songs found, none picked, pick one, remove it: nothing is picked', () => {
    const three = listed({}, entry(1), entry(2), entry(3));
    const byNone = pickAllFound([three], false);
    const [, , third] = refs([three]);
    const byHand = pickFound(
        pickFound(pickFound([three], refs([three])[0], false), refs([three])[1], false),
        third,
        false,
    );
    for (const none of [byNone, byHand]) {
        assert.deepEqual(pickedIn(none[0]), [false, false, false]);
        const second = refs(none)[1];
        const one = pickFound(none, second, true);
        assert.deepEqual(pickedIn(one[0]), [false, true, false]);
        const after = removeFound(one, refs(one)[1]);
        assert.deepEqual(pickedIn(after[0]), [false, false]);
        assert.equal(after[0].selected, false);
    }
});
