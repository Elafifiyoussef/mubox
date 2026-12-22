/**
 * Same rules as mubox's urls.py. No imports: unit tested with Node's built-in test runner. A video inside a playlist or
 * mix counts as the playlist (a mix is read from that video); only a private list or a personal mix leaves the video
 * alone.
 */

export type LinkKind = 'album' | 'link' | 'mix' | 'playlist' | 'song' | 'video';

export interface ParsedLink {
    id: string;
    kind: 'mix' | 'playlist' | 'spotify' | 'video';
    /** Check's Max; none means the kind's default (rangeOf). */
    limit?: number;
    music?: boolean;
    /** None for a short share link, which only Check can follow. */
    spotifyType?: SpotifyType;
    /** Check's From; none means 1. */
    start?: number;
    url: string;
}

const HOSTS = new Set([
    'm.youtube.com',
    'music.youtube.com',
    'www.youtube.com',
    'youtu.be',
    'youtube.com',
]);
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const PLAYLIST_ID = /^[A-Za-z0-9_-]{10,}$/;
// RDCLAK5uy_ is a playlist YouTube Music made, not a mix.
const PLAYLIST_PREFIXES = ['PL', 'OLAK5uy_', 'UU', 'FL', 'RDCLAK5uy_'];
const PERSONAL_MIXES = ['RDMM', 'RDTMAK5uy_'];
const VIDEO_PATHS = new Set(['embed', 'live', 'shorts']);
// music.youtube.com/browse/<id>: an album page.
const ALBUM_PAGE = /^MPREb_[A-Za-z0-9_-]+$/;
const SPOTIFY_HOSTS = new Set(['open.spotify.com', 'play.spotify.com']);
const SPOTIFY_SHORT_HOSTS = new Set(['spoti.fi', 'spotify.link']);
const SHORT_CODE = /^[A-Za-z0-9_-]{3,40}$/;
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
const SPOTIFY_TYPES = ['album', 'playlist', 'track'] as const;
type SpotifyType = (typeof SPOTIFY_TYPES)[number];

const spotify = (type: string | undefined, id: string | undefined): null | ParsedLink =>
    type && id && (SPOTIFY_TYPES as readonly string[]).includes(type) && SPOTIFY_ID.test(id)
        ? {
              id,
              kind: 'spotify',
              spotifyType: type as SpotifyType,
              url: `https://open.spotify.com/${type}/${id}`,
          }
        : null;

const parseSpotify = (url: URL): null | ParsedLink => {
    let segments = url.pathname.split('/').filter(Boolean);
    if (segments[0]?.startsWith('intl-')) segments = segments.slice(1);
    if (segments[0] === 'embed') segments = segments.slice(1);
    return spotify(segments[0], segments[1]);
};

const spotifyShort = (url: URL): null | ParsedLink => {
    const segments = url.pathname.split('/').filter(Boolean);
    const host = url.hostname.toLowerCase();
    return segments.length === 1 && SHORT_CODE.test(segments[0])
        ? { id: segments[0], kind: 'spotify', url: `https://${host}/${segments[0]}` }
        : null;
};

const video = (id: null | string | undefined): null | ParsedLink =>
    id && VIDEO_ID.test(id)
        ? { id, kind: 'video', url: `https://www.youtube.com/watch?v=${id}` }
        : null;

export const isMix = (id: string) =>
    id.startsWith('RD') && !PLAYLIST_PREFIXES.some((prefix) => id.startsWith(prefix));

/** RD<id> or RDAMVM<id>. */
const mixSeed = (id: string) =>
    ['RDAMVM', 'RD']
        .filter((prefix) => id.startsWith(prefix))
        .map((prefix) => id.slice(prefix.length))
        .find((rest) => VIDEO_ID.test(rest));

/** `seed`: the song a mix is read from. */
const playlist = (raw: null | string | undefined, seed?: string): null | ParsedLink => {
    if (!raw || ['LL', 'LM', 'WL'].includes(raw)) return null;
    if (PERSONAL_MIXES.some((prefix) => raw.startsWith(prefix))) return null;
    const id = raw.startsWith('VL') ? raw.slice(2) : raw;
    if (!PLAYLIST_ID.test(id)) return null;
    const url = `https://www.youtube.com/playlist?list=${id}`;
    if (isMix(id)) {
        const song = seed && VIDEO_ID.test(seed) ? seed : mixSeed(id);
        return { id, kind: 'mix', url: song ? `${url}&v=${song}` : url };
    }
    if (!PLAYLIST_PREFIXES.some((prefix) => id.startsWith(prefix))) return null;
    return { id, kind: 'playlist', url };
};

const urlOn = (raw: string, hosts: Set<string>): null | URL => {
    const text = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw.trim())
        ? raw.trim()
        : `https://${raw.trim()}`;
    let url: URL;
    try {
        url = new URL(text);
    } catch {
        return null;
    }
    if (!['http:', 'https:'].includes(url.protocol) || !hosts.has(url.hostname.toLowerCase())) {
        return null;
    }
    return url;
};

const youtubeUrl = (raw: string) => urlOn(raw, HOSTS);

// mubox's defaults; a mix never ends, and Spotify's page shows at most 100 songs of a playlist.
const RANGE = {
    mix: { limit: 50, max: 5000 },
    playlist: { limit: 500, max: 5000 },
    spotify: { limit: 100, max: 100 },
};

/** Null for a single song, or a short Spotify link that isn't followed yet. */
export const rangeOf = (link: ParsedLink): null | { limit: number; max: number; start: number } => {
    const kind =
        link.kind === 'spotify'
            ? link.spotifyType === 'album' || link.spotifyType === 'playlist'
                ? 'spotify'
                : null
            : link.kind === 'video'
              ? null
              : link.kind;
    if (!kind) return null;
    const { limit, max } = RANGE[kind];
    return { limit: Math.min(link.limit ?? limit, max), max, start: link.start ?? 1 };
};

export const fromYoutubeMusic = (raw: string) =>
    youtubeUrl(raw)?.hostname.toLowerCase() === 'music.youtube.com';

/** YouTube builds My Mix only for the signed-in account. */
export const isPersonalMix = (raw: string) => {
    const list = youtubeUrl(raw)?.searchParams.get('list');
    return !!list && PERSONAL_MIXES.some((prefix) => list.startsWith(prefix));
};

/** What the user calls the link: album links (OLAK5uy_, MPREb_) are playlists to mubox. */
export const linkKind = (link: ParsedLink): LinkKind => {
    if (link.kind === 'spotify') {
        if (!link.spotifyType) return 'link';
        return link.spotifyType === 'track' ? 'song' : link.spotifyType;
    }
    const isAlbum = ['MPREb_', 'OLAK5uy_'].some((prefix) => link.id.startsWith(prefix));
    if (link.kind === 'playlist' && isAlbum) return 'album';
    return link.kind === 'video' && link.music ? 'song' : link.kind;
};

export function parseLink(raw: string): null | ParsedLink {
    if (/^spotify:/i.test(raw.trim())) {
        const [, type, id] = raw.trim().split(':');
        return spotify(type, id);
    }
    const spotifyUrl = urlOn(raw, SPOTIFY_HOSTS);
    if (spotifyUrl) return parseSpotify(spotifyUrl);
    const shortUrl = urlOn(raw, SPOTIFY_SHORT_HOSTS);
    if (shortUrl) return spotifyShort(shortUrl);
    const url = youtubeUrl(raw);
    if (!url) return null;
    const segments = url.pathname.split('/').filter(Boolean);
    // A trailing slash pasted after the query ends up inside the last value.
    const v = url.searchParams.get('v')?.replace(/\/+$/, '');
    const list = url.searchParams.get('list')?.replace(/\/+$/, '');

    const inList = (id: string | undefined) => video(id) && (playlist(list, id) ?? video(id));
    if (url.hostname.toLowerCase() === 'youtu.be') return inList(segments[0]);
    const head = segments[0] ?? '';
    if (head === 'watch') return v !== undefined ? inList(v) : playlist(list);
    if (VIDEO_PATHS.has(head)) return video(segments[1]);
    // `&v=` on a playlist link is mubox's own way to name a mix's song.
    if (head === 'playlist') return playlist(list, v);
    // An album page, or a playlist's page (VL<id>).
    if (head === 'browse' && url.hostname.toLowerCase() === 'music.youtube.com') {
        const page = segments[1] ?? '';
        if (ALBUM_PAGE.test(page))
            return { id: page, kind: 'playlist', url: `https://music.youtube.com/browse/${page}` };
        return page.startsWith('VL') ? playlist(page) : null;
    }
    return null;
}
