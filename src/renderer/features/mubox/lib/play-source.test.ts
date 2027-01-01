// Run: pnpm test:listening
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as playSource from './play-source.ts';

const { resolvePlaySource, sourceFromRoute, tagPlaySource, wasPicked } = playSource;

const song = (id: string, more = {}) => ({ album: 'Night', albumId: 'al1', id, ...more });

test('the page says where a list of songs came from', () => {
    const cases: [string, string, null | string | undefined][] = [
        ['/playlists/p1/songs', 'playlist', 'p1'],
        ['/library/albums/al1?x=1', 'album', 'al1'],
        ['/library/albums/dummy/al1', 'album', 'al1'],
        ['/library/album-artists/ar1/top-songs', 'artist', 'ar1'],
        ['/library/artists/ar1', 'artist', 'ar1'],
        ['/library/genres/g%201', 'genre', 'g 1'],
        ['/library/folders?folder=1', 'folder', null],
        ['/library/songs', 'songs', null],
        ['/favorites', 'favorites', null],
        ['/search/song?query=secret', 'search', null],
        ['/now-playing', 'queue', null],
        ['/', 'home', null],
        ['', 'home', null],
        ['/library/albums', 'unknown', undefined],
        ['/settings', 'unknown', undefined],
    ];
    for (const [route, type, id] of cases) {
        const found = sourceFromRoute(route);
        assert.deepEqual([found.type, found.id], [type, id], route);
    }
});

test('a hint goes first, then the item that was played, then the page', () => {
    const base = { route: '/library/artists/ar1', songs: [song('a')] };
    assert.deepEqual(resolvePlaySource({ ...base, hint: { type: 'autodj' } }), { type: 'autodj' });
    assert.deepEqual(resolvePlaySource({ ...base, itemIds: ['al9'], itemType: 'album' }), {
        id: 'al9',
        type: 'album',
    });
    assert.deepEqual(resolvePlaySource({ ...base, itemIds: ['al8', 'al9'], itemType: 'album' }), {
        id: 'ar1',
        type: 'artist',
    });
    assert.deepEqual(
        resolvePlaySource({ itemIds: ['1', '2'], itemType: 'album', route: '/x', songs: [] }),
        { type: 'album' },
    );
});

test('songs fetched one by one take the page', () => {
    assert.equal(
        resolvePlaySource({
            itemIds: ['a'],
            itemType: 'song',
            route: '/favorites',
            songs: [song('a')],
        }).type,
        'favorites',
    );
});

test('an album opened inside the albums page is that album', () => {
    const songs = [song('a'), song('b')];
    assert.deepEqual(resolvePlaySource({ route: '/library/albums', songs }), {
        id: 'al1',
        type: 'album',
    });
    assert.equal(
        resolvePlaySource({
            route: '/library/albums',
            songs: [song('a'), song('b', { albumId: 'x' })],
        }).type,
        'unknown',
    );
});

test('the tag knows the name, how it was queued and which song was clicked', () => {
    const [a, b] = tagPlaySource(
        [song('a'), song('b')],
        { id: 'al1', type: 'album' },
        { now: 5, playSongId: 'b', playType: 'now' },
    );
    assert.deepEqual(a._playSource, {
        added: 5,
        clicked: false,
        id: 'al1',
        name: 'Night',
        queued_as: 'now',
        type: 'album',
    });
    assert.equal(b._playSource.clicked, true);
    const [next] = tagPlaySource(
        [song('a')],
        { type: 'search' },
        { now: 5, playType: 'nextShuffle' },
    );
    assert.equal(next._playSource.queued_as, 'next');
    assert.equal(next._playSource.clicked, true);
    const [dropped] = tagPlaySource(
        [song('a')],
        { type: 'songs' },
        { now: 5, playType: { edge: 'top' } },
    );
    assert.equal(dropped._playSource.queued_as, null);
});

test('a click on a song in the queue is a pick, the first song of an album is not', () => {
    const [first] = tagPlaySource(
        [song('a'), song('b')],
        { id: 'al1', type: 'album' },
        { now: 10_000, playType: 'now' },
    );
    assert.equal(wasPicked(first, 10_020), false);
    assert.equal(wasPicked(first, 60_000), true);
    assert.equal(wasPicked(song('old'), 60_000), true);
});
