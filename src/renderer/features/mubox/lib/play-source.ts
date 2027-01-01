/**
 * Where a queued song was played from (docs/mubox/PLAN-listening-data.md, 4.3), kept on the queue entry.
 * No imports on purpose, like listening.ts: unit tested in play-source.test.ts.
 */

/** What a caller says when the page can't explain it (Auto DJ, radio, search, home, the remote control). */
export interface PlaySourceHint {
    id?: null | string;
    name?: null | string;
    type: PlaySourceType;
}

export interface PlaySourceTag {
    /** Unix ms: a song played long after that was clicked in the queue. */
    added: number;
    clicked: boolean;
    id: null | string;
    name: null | string;
    queued_as: null | QueuedAs;
    type: PlaySourceType;
}

export type PlaySourceType =
    | 'album'
    | 'artist'
    | 'autodj'
    | 'favorites'
    | 'folder'
    | 'genre'
    | 'home'
    | 'playlist'
    | 'queue'
    | 'radio'
    | 'remote'
    | 'search'
    | 'songs'
    | 'unknown';

export type QueuedAs = 'last' | 'next' | 'now' | 'shuffle';

/** The parts of a queue entry that are read here. */
export interface SourcedSong {
    /** `added`: Unix ms, a song played long after that was clicked in the queue. */
    _playSource?: { added: number; clicked: boolean };
    album?: null | string;
    albumArtists?: { id: string; name: string }[];
    albumId?: null | string;
    artists?: { id: string; name: string }[];
    genres?: { id: string; name: string }[];
    id: string;
}

const ITEM_TYPES: Record<string, PlaySourceType> = {
    album: 'album',
    albumArtist: 'artist',
    artist: 'artist',
    folder: 'folder',
    genre: 'genre',
    playlist: 'playlist',
};

/** Play.* values, spelled out because this file has no imports. */
const QUEUED_AS: Record<string, QueuedAs> = {
    index: 'now',
    last: 'last',
    lastShuffle: 'last',
    next: 'next',
    nextShuffle: 'next',
    now: 'now',
    shuffle: 'shuffle',
};

/** A song that plays within this long after it was added is the start of what was added. */
const JUST_ADDED_MS = 3000;

const PAGES: [RegExp, PlaySourceType][] = [
    [/^\/playlists\/([^/]+)/, 'playlist'],
    [/^\/library\/albums\/(?:dummy\/)?([^/]+)/, 'album'],
    [/^\/library\/(?:album-)?artists\/([^/]+)/, 'artist'],
    [/^\/library\/genres\/([^/]+)/, 'genre'],
    [/^\/library\/folders/, 'folder'],
    [/^\/library\/songs/, 'songs'],
    [/^\/favorites/, 'favorites'],
    [/^\/search/, 'search'],
    [/^\/(?:now-)?playing/, 'queue'],
    [/^\/?$/, 'home'],
];

/** `route` as the hash router writes it: `/library/albums/abc?sort=name`. */
export const sourceFromRoute = (route: string): PlaySourceHint => {
    const path = route.split('?')[0];
    for (const [pattern, type] of PAGES) {
        const match = path.match(pattern);
        if (match) return { id: match[1] ? decodeURIComponent(match[1]) : null, type };
    }
    return { type: 'unknown' };
};

export const resolvePlaySource = ({
    hint,
    itemIds,
    itemType,
    route,
    songs,
}: {
    hint?: PlaySourceHint;
    /** What was fetched to be played; none when the songs themselves were given. */
    itemIds?: string[];
    itemType?: string;
    route: string;
    songs: SourcedSong[];
}): PlaySourceHint => {
    if (hint) return hint;

    const type = itemType && ITEM_TYPES[itemType];
    if (type && itemIds?.length === 1) return { id: itemIds[0], type };

    const page = sourceFromRoute(route);
    // several albums from an artist's page are the artist's
    if (page.type !== 'unknown') return page;
    if (type) return { type };

    // an album opened inside a list of albums
    const albumId = songs[0]?.albumId;
    if (songs.length > 1 && albumId && songs.every((song) => song.albumId === albumId)) {
        return { id: albumId, type: 'album' };
    }
    return page;
};

/** The source's name as this song knows it. */
const nameFromSong = ({ id, type }: PlaySourceHint, song: SourcedSong): null | string => {
    if (!id) return null;
    const find = (list?: { id: string; name: string }[]) =>
        list?.find((item) => item.id === id)?.name ?? null;
    if (type === 'album') return song.albumId === id ? (song.album ?? null) : null;
    if (type === 'artist') return find(song.artists) ?? find(song.albumArtists);
    if (type === 'genre') return find(song.genres);
    return null;
};

export const tagPlaySource = <T extends SourcedSong>(
    songs: T[],
    source: PlaySourceHint,
    options: { now: number; playSongId?: string; playType: unknown },
): (T & { _playSource: PlaySourceTag })[] => {
    const queuedAs =
        typeof options.playType === 'string' ? (QUEUED_AS[options.playType] ?? null) : null;
    // one song alone was chosen itself, also when the caller doesn't name it
    const clickedId = options.playSongId ?? (songs.length === 1 ? songs[0].id : undefined);
    return songs.map((song) => ({
        ...song,
        _playSource: {
            added: options.now,
            clicked: song.id === clickedId,
            id: source.id ?? null,
            name: source.name ?? nameFromSong(source, song),
            queued_as: queuedAs,
            type: source.type,
        },
    }));
};

/** Whether the user chose this very song, when the player says that something was picked. */
export const wasPicked = (song: SourcedSong, now: number): boolean => {
    const source = song._playSource;
    // it was in the queue already: the queue row itself was clicked
    if (!source || now - source.added > JUST_ADDED_MS) return true;
    return Boolean(source.clicked);
};
