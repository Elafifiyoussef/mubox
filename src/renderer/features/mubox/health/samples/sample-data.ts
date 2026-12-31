import type {
    AlbumMissing,
    AlbumReviewItem,
    AlbumSplit,
    ArtistCheckItem,
    ArtistCheckList,
    CardRelease,
    CleanupCover,
    CleanupLock,
    CleanupOption,
    CleanupRun,
    CleanupSettings,
    CleanupSummary,
    CleanupValue,
    DuplicateGroup,
    HistoryRun,
    ListeningSummary,
    MissingItem,
    RepairItem,
    SearchArtist,
    SearchRelease,
    SelfTestCheck,
    SongReviewItem,
    UploaderRule,
    UploaderSuggestion,
} from '/@/renderer/features/mubox/api/cleanup-api';
import type { SampleScenario } from '/@/renderer/features/mubox/health/samples/sample-mode';

/**
 * Made-up Library Health data in the shapes the backend sends, with every name invented, in more than one
 * script and length, so every screen can be looked at without a run.
 */

export const SAMPLE_PREFIX = 'smp-';

type Song = [id: string, title: string, artist: string, album: null | string, seconds: number];

const SONG_LIST: Song[] = [
    ['smp-24', 'Rilo - ２４ ft. Luna/Sora【Original】', 'Rilo', null, 203],
    ['smp-boats', 'Paper Boats', 'PaperBoatUploads', 'Paper Boats', 214],
    ['smp-rain', 'Blue Rain', 'hollow fox', 'Blue Rain', 197],
    ['smp-nee', 'ねえ聞いてる！！！', 'こはる', null, 156],
    ['smp-signal-1', 'Signal Fire', 'Glass Harbor', 'Lantern Songs', 251],
    ['smp-signal-2', 'Signal Fire', 'Glass Harbor', 'Lantern Songs', 251],
    ['smp-signal-3', 'Signal Fire', 'GlassHarbor', null, 252],
    ['smp-birds', 'Night Birds', 'Glass Harbor', 'Low Tide', 240],
    ['smp-dream', 'D.R.E.A.M. / ルナ - K7v2 (まどろみ灯台REMIX)', 'まどろみ灯台', null, 188],
    ['smp-compass', 'Compass', 'Glass Harbor', 'Lantern Songs', 233],
    ['smp-puppet', 'からくり', 'Glass Harbor', 'Low Tide', 200],
    ['smp-sunny', 'ひなたぼっこ♡', '北野しおり', '知らない駅', 165],
    ['smp-snow-1', 'First Snow', 'Ava Linden', 'First Snow', 257],
    ['smp-snow-2', 'First Snow (2022 Remastered)', 'Ava Linden', 'First Snow', 259],
    ['smp-daybreak', 'Daybreak', 'ゆずは', 'Daybreak', 222],
    ['smp-breeze', 'そよ風', '北野しおり', '夕凪の町', 230],
    ['smp-window', 'by the window', '北野しおり', 'はじまりEP', 222],
    ['smp-lights', '灯りを見つけてね', '北野しおり', '遠い岸辺', 292],
    [
        'smp-long',
        '眠れない夜に遠くの街の明かりを数えてしまうのは雨のせいかもしれないけれど (feat. ソラ) [Official Music Video]',
        'ソラノ星人',
        '海の向こうで会おうねと手紙に書いたのに返事はまだ届かない',
        318,
    ],
    ['smp-wasure', 'わすれもの / ルナ', 'まどろみ灯台', null, 179],
    ['smp-shiori-01', 'ゆうぐれ', '北野しおり', 'ゆうぐれ', 188],
    ['smp-shiori-03', 'ともしび', '北野しおり', 'ともしび', 281],
    ['smp-shiori-04', 'よる', '北野しおり', null, 282],
    ['smp-shiori-08', 'さよなら', '北野しおり', '灯台の手紙', 290],
    ['smp-lantern-01', 'Lantern 1', 'Glass Harbor', 'Lantern Songs', 155],
    ['smp-lantern-02', 'Lantern 2', 'Glass Harbor', 'Lantern Songs', 160],
    ['smp-lantern-03', 'Lantern 3', 'Glass Harbor', 'Lantern Songs', 165],
    [
        'smp-sea',
        '【Luna】- Open Sea (Demo Version) 【Glass Harbor】',
        'Glass Harbor / GlassHarbor',
        null,
        245,
    ],
    ['smp-honey', 'honey days', '北野しおり', 'はじまりEP', 201],
    ['smp-snowfall', 'First Snow', 'Ava Linden', 'First Snow', 257],
    ['smp-tide', 'Nagi - TIDE', '「青」AOMUSIC', null, 241],
    ['smp-mado-01', '窓辺の朝', '北野しおり', '窓辺の続き', 200],
    ['smp-mado-02', '青空', '北野しおり', 'Madobe no Tsuzuki', 210],
    ['smp-mado-05', 'nobody knows yet', '北野しおり', 'まだ言えないけど', 250],
];

const SONGS = new Map(SONG_LIST.map((song) => [song[0], song]));

const song = (id: string) => {
    const [, title, artist, album, seconds] = SONGS.get(id) ?? ([id, id, '', null, 0] as Song);
    return { album, artist, seconds, title };
};

/** Also for the Downloader's tour. */
export { song as sampleSong };

// --- pictures ----------------------------------------------------------------------------------------------------

const hue = (seed: string) => [...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);

const escapeXml = (text: string) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A square picture in a color of its own, with a letter in its middle. */
export const sampleSvg = (seed: string, letter: string) => {
    const h = hue(seed);
    return [
        '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">',
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">',
        `<stop offset="0" stop-color="hsl(${h},55%,58%)"/>`,
        `<stop offset="1" stop-color="hsl(${(h + 70) % 360},50%,28%)"/>`,
        '</linearGradient></defs><rect width="300" height="300" fill="url(#g)"/>',
        '<text x="150" y="150" dominant-baseline="central" text-anchor="middle" font-size="120"',
        ` font-family="sans-serif" fill="white" fill-opacity="0.85">${escapeXml(letter)}</text></svg>`,
    ].join('');
};

const picture = (seed: string, letter: string) =>
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sampleSvg(seed, letter))}`;

/** The picture a sample song's cover file has: its title's first letter. */
export const sampleSongCover = (videoId: string) => {
    const { title } = song(videoId);
    const letter = [...title.replace(/^[【[(「]+/, '')][0] ?? '?';
    return sampleSvg(videoId, letter);
};

/** A picture link that never loads, for the "Couldn't load" state. */
const BROKEN_PICTURE = 'https://covers.invalid/release/0000/front-1200.jpg';

const coverFile = (width: number, bytes = width * 180): CleanupCover => ({
    bytes,
    height: width,
    sha1: `sample${width}${bytes}`,
    width,
});

// --- time --------------------------------------------------------------------------------------------------------

const now = () => Math.floor(Date.now() / 1000);
const minutesAgo = (minutes: number) => now() - minutes * 60;
const daysAgo = (days: number) => now() - days * 86_400;

// --- review cards ------------------------------------------------------------------------------------------------

const opt = (
    value: CleanupOption['value'],
    source: string,
    score: number,
    guess = false,
): CleanupOption => ({ guess, score, source, value });

const field = (current: CleanupValue, options: CleanupOption[], why = 'score') => ({
    current,
    options,
    why,
});

const cover = (width: number, source: string, score: number, url?: string) =>
    opt({ size: width, url: url ?? picture(`${source}${width}`, '♪') }, source, score);

type SongData = SongReviewItem['data'];

const songCard = (
    id: number,
    videoId: string,
    data: SongData,
    shown?: Partial<SongReviewItem['song']>,
): SongReviewItem => {
    const { album, artist, title } = song(videoId);
    return {
        created: minutesAgo(id),
        data,
        id,
        kind: 'song',
        run_id: 'sample-run-today',
        song: { album, artist, title, ...shown },
        video_id: videoId,
    };
};

const release = (
    id: string,
    title: string,
    type: string,
    year: string,
    track: number,
    trackCount: number,
    secondary: string[] = [],
): CardRelease => ({
    disc: 1,
    group: `rg-${id}`,
    id,
    secondary,
    title,
    track,
    track_count: trackCount,
    type,
    year,
});

const MB_SHIORI = 'b0000001-0000-4000-8000-000000000000';
const LETTERS = 'rel-letters-4f0d-9a1b-3c2e5d6f7a80';
const LETTERS_GROUP = 'rg-letters-77aa-4c1d-8e2f-90ab12cd34ef';

/** The songs of 灯台の手紙 that share the album's changes: one album group card. */
const lettersCard = (
    id: number,
    videoId: string,
    track: number,
    currentAlbum: null | string,
    single: boolean,
) =>
    songCard(id, videoId, {
        acoustid: { score: 97, state: 'matched' },
        fields: {
            album: field(
                currentAlbum,
                [opt('灯台の手紙', 'musicbrainz', 88)],
                single ? 'single' : 'score',
            ),
            albumartist: field(null, [opt('北野しおり', 'musicbrainz', 88)]),
            cover: field(coverFile(480), [cover(1200, 'coverart', 88), cover(1000, 'deezer', 74)]),
            date: field(null, [opt('2021', 'musicbrainz', 88)]),
            mb_albumid: field(null, [opt(LETTERS, 'musicbrainz', 88)]),
            mb_releasegroupid: field(null, [opt(LETTERS_GROUP, 'musicbrainz', 88)]),
            mb_trackid: field(null, [
                opt(`8c1f${track}a20-51d3-4f0e-b8c7-2a9e6d4c1b0${track}`, 'musicbrainz', 97),
            ]),
            track: field(null, [opt(track, 'musicbrainz', 88)]),
        },
        match: {
            album: '灯台の手紙',
            release: LETTERS,
            score: 88,
            title: song(videoId).title,
            via: 'album',
        },
        notes: [],
        releases: [
            release(LETTERS, '灯台の手紙', 'Album', '2021', track, 8),
            release('rel-hs', 'シングル集', 'EP', '2021', 1, 3),
        ],
    });

const songCards = (): SongReviewItem[] => [
    // a song nothing identified: its YouTube title read as title, artist and singers, all guesses
    songCard(
        101,
        'smp-sea',
        {
            acoustid: { state: 'unknown' },
            fields: {
                artist: field(
                    'Glass Harbor / GlassHarbor',
                    [opt('Glass Harbor', 'title', 60, true)],
                    'title reading',
                ),
                artists: field(
                    ['Glass Harbor / GlassHarbor'],
                    [opt(['Glass Harbor', 'ルナ'], 'title', 60, true)],
                    'title reading',
                ),
                genre: field(null, [opt('Vocaloid', 'musicbrainz', 60, true)], 'artist genre'),
                title: field(
                    '【Luna】- Open Sea (Demo Version) 【Glass Harbor】',
                    [opt('Open Sea (Demo Version)', 'title', 60, true)],
                    'title reading',
                ),
            },
            match: null,
            notes: [],
            releases: [],
        },
        { album: null },
    ),
    // matched by its sound: the real artist instead of the uploader, a single, two covers
    songCard(102, 'smp-boats', {
        acoustid: { score: 94, state: 'matched' },
        fields: {
            acoustid_id: field(null, [opt('9f2c7e14-3b6a-4d58-a0e1-7c4b2d9f6a35', 'acoustid', 94)]),
            album_source: field('title', [opt('single', 'musicbrainz', 94)]),
            artist: field('PaperBoatUploads', [
                opt('Mira Vale', 'musicbrainz', 94),
                opt('Mira Vale feat. ルナ', 'deezer', 81),
                opt('PaperBoatUploads', 'itunes', 40, true),
            ]),
            artists: field(['PaperBoatUploads'], [opt(['Mira Vale', 'ルナ'], 'musicbrainz', 94)]),
            cover: field(coverFile(360, 41_000), [
                cover(1200, 'coverart', 94),
                cover(1000, 'deezer', 81),
                cover(600, 'itunes', 70),
            ]),
            date: field(null, [opt('2021-03-09', 'musicbrainz', 94), opt('2021', 'deezer', 81)]),
            genre: field(null, [
                opt('Vocaloid', 'lastfm', 72),
                opt('J-Pop', 'deezer', 64),
                opt('Electronic', 'itunes', 52, true),
            ]),
            isrc: field(null, [opt('JPX402100118', 'deezer', 81)]),
            mb_artistid: field(null, [
                opt('a3c8d0b1-6e2f-4a19-9d7c-5b8e1f0a2c43', 'musicbrainz', 94),
            ]),
        },
        match: { album: 'Paper Boats', score: 94, title: 'Paper Boats', via: 'fingerprint' },
        notes: [],
        releases: [
            release('rel-boats', 'Paper Boats', 'Single', '2021', 1, 2),
            release('rel-sampler', 'Spring Sampler 2021', 'Album', '2021', 14, 32, ['Compilation']),
        ],
    }),
    lettersCard(103, 'smp-shiori-01', 1, 'ゆうぐれ', true),
    lettersCard(104, 'smp-shiori-03', 3, 'ともしび', true),
    lettersCard(105, 'smp-shiori-04', 4, null, false),
    // matched by name only, weak fingerprint: title cut down, three artists
    songCard(
        106,
        'smp-24',
        {
            acoustid: { score: 41, state: 'weak' },
            fields: {
                artists: field(['Rilo'], [opt(['Rilo', 'Luna', 'Sora'], 'title', 58, true)]),
                genre: field(null, [
                    opt('Vocaloid', 'lastfm', 58),
                    opt('Pop', 'deezer', 52),
                    opt('Electronic', 'itunes', 50, true),
                ]),
                title: field('Rilo - ２４ ft. Luna/Sora【Original】', [
                    opt('２４', 'musicbrainz', 58),
                    opt('24', 'deezer', 55),
                ]),
            },
            match: { score: 58, title: '２４', via: 'search' },
            notes: [],
            releases: [release('rel-24', '２４', 'Single', '2022', 1, 1)],
        },
        { album: null },
    ),
    // a genre it already has: the other one waits
    songCard(107, 'smp-daybreak', {
        acoustid: { state: 'no_recording' },
        fields: {
            artist: field('ゆずは', [opt('ゆずは (yuzuha)', 'deezer', 66)]),
            genre: field(
                'J-Pop',
                [opt('Vocaloid', 'lastfm', 82), opt('Rock', 'discogs', 61)],
                'has genre',
            ),
        },
        match: { album: 'Daybreak', score: 82, title: 'Daybreak', via: 'isrc' },
        notes: [],
        releases: [release('rel-daybreak', 'Daybreak', 'Single', '2020', 1, 1)],
    }),
    // two of your songs fit these tracks: the track number waits for a look
    songCard(108, 'smp-lights', {
        acoustid: { score: 99, state: 'matched' },
        fields: {
            artists: field(['北野しおり'], [opt(['北野しおり', 'つきしろ'], 'musicbrainz', 92)]),
            track: field(
                null,
                [opt(5, 'musicbrainz', 70), opt(4, 'musicbrainz', 68)],
                'unsure track',
            ),
        },
        match: {
            album: '遠い岸辺',
            score: 92,
            title: '灯りを見つけてね',
            via: 'album',
        },
        notes: [],
        releases: [
            release('rel-kishibe', '遠い岸辺', 'Album', '2024', 5, 5),
            release('rel-kishibe-dx', '遠い岸辺 (Deluxe)', 'Album', '2024', 5, 12),
        ],
    }),
    // a genre from its artist only; the fingerprint tool is missing
    songCard(
        109,
        'smp-wasure',
        {
            acoustid: { state: 'no_fpcalc' },
            fields: {
                artists: field(
                    ['まどろみ灯台'],
                    [opt(['まどろみ灯台', 'ルナ'], 'title', 60, true)],
                    'title reading',
                ),
                genre: field(null, [opt('Vocaloid', 'musicbrainz', 60, true)], 'artist genre'),
                title: field(
                    'わすれもの / ルナ',
                    [opt('わすれもの', 'title', 60, true)],
                    'title reading',
                ),
            },
            match: null,
            notes: [],
            releases: [],
        },
        { album: null },
    ),
    // a cover link that never loads; applying it fails and the cover stays on the card
    songCard(110, 'smp-snowfall', {
        acoustid: { detail: 'HTTP 503', state: 'error' },
        fields: {
            albumartist_sort: field(null, [opt('Linden Ava', 'musicbrainz', 90)]),
            artist_sort: field(null, [opt('Linden Ava', 'musicbrainz', 90)]),
            cover: field(coverFile(640), [
                cover(1200, 'coverart', 90, BROKEN_PICTURE),
                cover(1000, 'deezer', 84),
            ]),
            mb_albumartistid: field(null, [
                opt('6fd3c5a1-8e0b-4c2f-9d6a-1b7e3f5c0a92', 'musicbrainz', 90),
            ]),
        },
        match: { album: 'First Snow', score: 90, title: 'First Snow', via: 'isrc' },
        notes: [],
        releases: [
            release('rel-firstsnow', 'First Snow', 'Album', '1999', 7, 11),
            release(
                'rel-firstsnow-15',
                'First Snow (15th Anniversary Edition)',
                'Album',
                '2014',
                7,
                22,
            ),
            release('rel-linden-best', 'Ava Linden Singles Vol.1', 'Album', '2004', 4, 15, [
                'Compilation',
            ]),
        ],
    }),
    // the "other" kind: compilation flag and disc; no AcoustID key
    songCard(
        111,
        'smp-nee',
        {
            acoustid: { state: 'no_key' },
            fields: {
                artist: field('こはる', [opt('こはる feat. ソラ', 'deezer', 76)]),
                comp: field(false, [opt(true, 'musicbrainz', 76)]),
                disc: field(null, [opt(2, 'musicbrainz', 76)]),
                title: field('ねえ聞いてる！！！', [opt('ねえ聞いてる!!!', 'deezer', 76)]),
            },
            match: { album: 'Indie Compilation vol.3', score: 76, via: 'search' },
            notes: [],
            releases: [
                release('rel-indie3', 'Indie Compilation vol.3', 'Album', '2023', 9, 24, [
                    'Compilation',
                ]),
            ],
        },
        { album: null },
    ),
    // very long names, and an older card that does not say what AcoustID answered
    songCard(112, 'smp-long', {
        fields: {
            album: field('海の向こうで会おうねと手紙に書いたのに返事はまだ届かない', [
                opt(
                    '海の向こうで会おうねと手紙に書いたのに返事はまだ届かない (Special Edition)',
                    'musicbrainz',
                    71,
                ),
            ]),
            artist_sort: field(null, [opt('Sorano Seijin', 'musicbrainz', 71)]),
            title: field(
                '眠れない夜に遠くの街の明かりを数えてしまうのは雨のせいかもしれないけれど (feat. ソラ) [Official Music Video]',
                [
                    opt(
                        '眠れない夜に遠くの街の明かりを数えてしまうのは雨のせいかもしれないけれど (feat. ソラ)',
                        'musicbrainz',
                        71,
                    ),
                    opt(
                        'Nemurenai Yoru ni Tooku no Machi no Akari wo Kazoete Shimau no wa Ame no Sei kamo Shirenai Keredo',
                        'deezer',
                        62,
                    ),
                ],
            ),
        },
        match: { score: 71, via: 'search' },
    }),
    // a remix kept in the title; the file could not be read for a fingerprint
    songCard(
        113,
        'smp-dream',
        {
            acoustid: { state: 'unreadable' },
            fields: {
                artist: field('まどろみ灯台', [opt('K7v2', 'title', 60, true)], 'title reading'),
                title: field(
                    'D.R.E.A.M. / ルナ - K7v2 (まどろみ灯台REMIX)',
                    [opt('D.R.E.A.M. (まどろみ灯台REMIX)', 'title', 60, true)],
                    'title reading',
                ),
            },
            match: null,
            notes: [],
            releases: [],
        },
        { album: null },
    ),
    // AcoustID refused the key; one title in romaji gets its original name
    songCard(114, 'smp-mado-05', {
        acoustid: { state: 'bad_key' },
        fields: {
            album: field('まだ言えないけど', [
                opt('窓辺の続き', 'musicbrainz', 86),
                opt('まだ言えないけど', 'musicbrainz', 80),
            ]),
            title: field('nobody knows yet', [opt('まだ言えないけど', 'musicbrainz', 86)]),
            track: field(null, [opt(6, 'musicbrainz', 86)]),
        },
        match: {
            album: '窓辺の続き',
            score: 86,
            title: 'まだ言えないけど',
            via: 'album',
        },
        notes: [],
        releases: [
            release('rel-mado', '窓辺の続き', 'Album', '2023', 6, 9),
            release('rel-yet', 'まだ言えないけど', 'Single', '2022', 1, 1),
        ],
    }),
    // AcoustID is turned off
    songCard(115, 'smp-tide', {
        acoustid: { state: 'off' },
        fields: {
            artist: field('「青」AOMUSIC', [opt('Nagi', 'title', 60, true)], 'title reading'),
            title: field('Nagi - TIDE', [opt('TIDE', 'title', 60, true)], 'title reading'),
        },
        match: null,
        notes: [],
        releases: [],
    }),
    // another album with a Latin name: its name, track, year and cover wait together
    songCard(116, 'smp-breeze', {
        acoustid: { score: 97, state: 'matched' },
        fields: {
            album: field('夕凪の町', [opt('Orange Soda', 'musicbrainz', 95)], 'other album'),
            date: field(null, [opt('2021', 'musicbrainz', 95)], 'other album'),
            mb_albumid: field(null, [opt('rel-soda-7d2e', 'musicbrainz', 95)], 'other album'),
            track: field(null, [opt(4, 'musicbrainz', 95)], 'other album'),
        },
        match: {
            album: 'Orange Soda',
            score: 95,
            title: 'そよ風',
            via: 'search',
        },
        notes: [],
        releases: [release('rel-soda-7d2e', 'Orange Soda', 'Album', '2021', 4, 12)],
    }),
];

const albumCard = (id: number, videoId: string, data: AlbumReviewItem['data']): AlbumReviewItem => {
    const { album, artist, title } = song(videoId);
    return {
        created: minutesAgo(id),
        data,
        id,
        kind: 'album',
        run_id: 'sample-run-today',
        song: { album, artist, title },
        video_id: videoId,
    };
};

const albumTrack = (videoId: string, track: number, title: string, length: number) => ({
    disc: 1,
    length,
    song: song(videoId).title,
    song_length: song(videoId).seconds,
    title,
    track,
});

const albumCards = (): AlbumReviewItem[] => [
    // one song locked, one on another release
    albumCard(201, 'smp-honey', {
        blocked: ['smp-window'],
        current: 'はじまりEP',
        folder: '北野しおり/はじまりEP',
        proposed: '夕凪の町',
        score: 86,
        songs: ['smp-honey', 'smp-window', 'smp-breeze'],
        split: ['smp-breeze'],
        tracks: {
            'smp-honey': albumTrack('smp-honey', 1, 'honey days', 201),
            'smp-window': albumTrack('smp-window', 2, 'by the window', 222),
        },
        values: {
            'smp-honey': { albumartist: '北野しおり', date: '2022-03-01', mb_albumid: 'rel-mise' },
            'smp-window': {
                albumartist: '北野しおり',
                date: '2022-03-01',
                mb_albumid: 'rel-mise',
            },
        },
    }),
    // only the song lengths fit
    albumCard(202, 'smp-lantern-01', {
        blocked: [],
        by: 'length',
        current: 'Glass Harbor Best',
        folder: 'Glass Harbor/Glass Harbor Best',
        proposed: 'Lantern Songs',
        score: 64,
        songs: ['smp-lantern-01', 'smp-lantern-02', 'smp-lantern-03', 'smp-compass'],
        split: [],
        tracks: {
            'smp-compass': albumTrack('smp-compass', 11, 'Compass', 234),
            'smp-lantern-01': albumTrack('smp-lantern-01', 1, 'Lantern 1', 155),
            'smp-lantern-02': albumTrack('smp-lantern-02', 2, 'Lantern 2', 160),
            'smp-lantern-03': albumTrack('smp-lantern-03', 3, 'Lantern 3', 166),
        },
        values: {
            'smp-compass': { albumartist: 'Glass Harbor', date: '2020-04-01', genre: 'Vocaloid' },
            'smp-lantern-01': {
                albumartist: 'Glass Harbor',
                date: '2020-04-01',
                genre: 'Vocaloid',
            },
            'smp-lantern-02': { albumartist: 'Glass Harbor', date: '2020-04-01', genre: 'Noise' },
            'smp-lantern-03': {
                albumartist: 'Glass Harbor',
                date: '2020-04-01',
                genre: 'Vocaloid',
            },
        },
    }),
    // songs with no album yet
    albumCard(203, 'smp-mado-01', {
        blocked: [],
        current: null,
        folder: '北野しおり',
        proposed: '窓辺の続き',
        score: 91,
        songs: ['smp-mado-01', 'smp-mado-02'],
        split: [],
        tracks: {
            'smp-mado-01': albumTrack('smp-mado-01', 1, '窓辺の朝', 200),
            'smp-mado-02': albumTrack('smp-mado-02', 2, '青空', 210),
        },
        values: {
            'smp-mado-01': { album_source: 'album', albumartist: '北野しおり', date: '2023-01-01' },
            'smp-mado-02': { album_source: 'album', albumartist: '北野しおり', date: '2023-01-01' },
        },
    }),
];

// --- duplicates and albums shown twice ---------------------------------------------------------------------------

const dupSong = (
    videoId: string,
    codec: string,
    bitrate: number,
    locked = false,
    complete = true,
): DuplicateGroup['songs'][number] => {
    const { album, artist, seconds, title } = song(videoId);
    const size = Math.round((bitrate * 125 * seconds) / (complete ? 1 : 20));
    return {
        album,
        artist,
        bitrate,
        codec,
        complete,
        duration: seconds,
        locked,
        path: `${artist}/${album ?? 'Singles'}/${title}.${codec === 'opus' ? 'opus' : 'm4a'}`,
        size,
        title,
        video_id: videoId,
    };
};

const duplicateGroups = (): DuplicateGroup[] => [
    {
        keep: 'smp-signal-1',
        kind: 'copies',
        songs: [
            dupSong('smp-signal-1', 'opus', 160),
            dupSong('smp-signal-3', 'aac', 128, true),
            dupSong('smp-signal-2', 'aac', 256, false, false),
        ],
    },
    {
        keep: 'smp-snow-2',
        kind: 'possible',
        songs: [dupSong('smp-snow-1', 'aac', 128), dupSong('smp-snow-2', 'opus', 160)],
    },
];

const splitSong = (
    videoId: string,
    part: number,
    values: AlbumSplit['songs'][number]['values'],
    locked = false,
) => {
    const { artist, title } = song(videoId);
    return { artist, locked, part, title, values, video_id: videoId };
};

const albumSplits = (): AlbumSplit[] => [
    {
        album: '窓辺の続き',
        albumartist: '北野しおり',
        differ: ['mb_albumid'],
        parts: 2,
        safe: true,
        songs: [
            splitSong('smp-mado-01', 1, { mb_albumid: 'rel-mado-9c3e-4b7a-a1d2-6f8e0b4c2d15' }),
            splitSong('smp-mado-02', 2, {
                mb_albumid: 'rel-mado-latn-1e5f-4d0b-8c9a-3b2f7e6d1a04',
            }),
        ],
    },
    {
        album: 'Low Tide',
        albumartist: 'Glass Harbor',
        differ: ['date', 'mb_releasegroupid'],
        parts: 3,
        safe: false,
        songs: [
            splitSong('smp-birds', 1, {
                date: '2018',
                mb_releasegroupid: 'rg-lowtide-5a1b-4c2d',
            }),
            splitSong('smp-puppet', 2, { date: '2019', mb_releasegroupid: 'rg-lowtide-5a1b-4c2d' }),
            splitSong('smp-sea', 3, { date: null, mb_releasegroupid: 'rg-cdr-0f9e-4d8c' }, true),
        ],
    },
];

// --- missing info ------------------------------------------------------------------------------------------------

const missingItem = (videoId: string, missing: string[]): MissingItem => {
    const { album, artist, title } = song(videoId);
    return { album, artist, missing, title, video_id: videoId };
};

const missingItems = (): MissingItem[] => [
    missingItem('smp-sea', ['cover', 'year', 'genre']),
    missingItem('smp-wasure', ['year', 'genre']),
    missingItem('smp-dream', ['genre']),
    missingItem('smp-long', ['cover']),
    missingItem('smp-tide', ['year']),
    missingItem('smp-nee', ['cover', 'genre']),
];

const missingTrack = (
    track: number,
    title: string,
    length: number,
    owned: AlbumMissing['missing'][number]['owned'] = null,
    waiting: AlbumMissing['missing'][number]['waiting'] = null,
) => ({ disc: 1, length, owned, recording: `rec-${track}-${title}`, title, track, waiting });

const albumsMissing = (): AlbumMissing[] => [
    {
        cover: picture('letters', '♪'),
        have: 4,
        missing: [
            missingTrack(2, 'あさ', 211),
            missingTrack(5, 'かぜ', 236, null, {
                album: null,
                title: 'かぜ',
                video_id: 'smp-daybreak',
            }),
            missingTrack(6, 'あめ', 244, {
                album: 'シングル集',
                title: 'あめ (single ver.)',
                video_id: 'smp-shiori-08',
            }),
            missingTrack(7, 'ゆき', 252),
        ],
        release: LETTERS,
        title: '灯台の手紙',
        tracks: 8,
        yt_album: '灯台の手紙',
    },
    {
        cover: picture('lanterns', 'L'),
        have: 4,
        missing: Array.from({ length: 17 }, (_, i) =>
            missingTrack(
                i + 4 + (i >= 7 ? 1 : 0),
                `Lantern ${i + 4 + (i >= 7 ? 1 : 0)}`,
                170 + 5 * i,
            ),
        ),
        release: 'rel-lanterns',
        title: 'Lantern Songs',
        tracks: 21,
        yt_album: 'Glass Harbor Best',
    },
];

// --- artists -----------------------------------------------------------------------------------------------------

const artistItems = (): ArtistCheckItem[] => [
    {
        checked: minutesAgo(40),
        data: {
            current: {
                biography: 'Shiori is a French electronic duo formed in Lyon in 2014.',
                image: picture('deezer-shiori', 'S'),
                link: 'https://www.deezer.com/artist/0',
                uploaded: false,
            },
            navidrome: { fans: 12, id: '0', name: 'Shiori' },
            right: { commons: null, deezer: null, mbid: MB_SHIORI, name: 'Kitano Shiori' },
            suggested: {
                biography: { lang: 'ja', text: '北野しおりは架空の音楽家です。' },
                image: picture('wiki-shiori', '北'),
                image_source: 'wikimedia',
            },
        },
        fixed: null,
        id: 'ar-shiori',
        mbid: MB_SHIORI,
        name: '北野しおり',
        state: 'wrong',
    },
    {
        checked: minutesAgo(40),
        data: {
            current: { biography: null, image: null, link: null, uploaded: false },
            suggested: {
                biography: null,
                image: picture('deezer-tsukishiro', 'つ'),
                image_source: 'deezer',
            },
        },
        fixed: null,
        id: 'ar-tsukishiro',
        mbid: null,
        name: 'つきしろ',
        state: 'missing',
    },
    {
        checked: minutesAgo(40),
        data: {
            current: {
                biography: 'Yuzu Ha is a Brazilian DJ.',
                image: picture('deezer-yuzuha', 'Y'),
                link: null,
                uploaded: false,
            },
            navidrome: { fans: 3410, id: '1', name: 'Yuzuha' },
            right: { commons: null, deezer: null, mbid: null, name: 'yuzuha' },
            suggested: { biography: null, image: null, image_source: 'deezer' },
        },
        fixed: null,
        id: 'ar-yuzuha',
        mbid: null,
        name: 'ゆずは',
        state: 'wrong',
    },
    {
        checked: daysAgo(2),
        data: {
            current: { biography: null, image: null, link: null, uploaded: true },
        },
        fixed: {
            biography: { lang: 'en', text: 'Glass Harbor is an invented band.' },
            image: picture('wiki-glass', 'G'),
        },
        id: 'ar-glass',
        mbid: 'b0000002-0000-4000-8000-000000000000',
        name: 'Glass Harbor',
        state: 'fixed',
    },
];

// --- uploaders, repair, locks, history ---------------------------------------------------------------------------

const uploaderRules = (): UploaderRule[] => [
    { artist: null, kind: 'uploader', songs: 7, uploader: 'まどろみ灯台' },
    { artist: 'Glass Harbor', kind: 'artist', songs: 12, uploader: 'PaperBoatUploads' },
    { artist: null, kind: 'title', songs: 1, uploader: '「青」AOMUSIC' },
];

const uploaderSuggestions = (): UploaderSuggestion[] => [
    { artist: 'Mira Vale', songs: 3, uploader: 'MUSIC ARCHIVE' },
    { artist: '北野しおり', songs: 1, uploader: 'shiori fan uploads' },
];

const repairItem = (videoId: string, target: string, track: number, locked = false): RepairItem => {
    const { album, artist, title } = song(videoId);
    return { artist, current: album, locked, target, title, track, video_id: videoId };
};

const repairItems = (): RepairItem[] => [
    repairItem('smp-honey', '夕凪の町', 1),
    repairItem('smp-window', '夕凪の町', 2, true),
    repairItem('smp-breeze', '夕凪の町', 3),
];

const lock = (
    id: number,
    scope: CleanupLock['scope'],
    reason: CleanupLock['reason'],
    target: { field?: string; name?: string; videoId?: string },
): CleanupLock => {
    const shown = target.videoId ? song(target.videoId) : null;
    return {
        created: daysAgo(id),
        display: target.name ?? null,
        field: target.field ?? null,
        id,
        name: target.name ?? null,
        reason,
        scope,
        song: shown ? { artist: shown.artist, title: shown.title } : undefined,
        video_id: target.videoId ?? null,
    };
};

const locks = (): CleanupLock[] => [
    lock(1, 'song', 'manual', { videoId: 'smp-window' }),
    lock(2, 'field', 'edit', { field: 'title', videoId: 'smp-long' }),
    lock(3, 'field', 'rejected', { field: 'genre', videoId: 'smp-daybreak' }),
    lock(4, 'field', 'outside', { field: 'cover', videoId: 'smp-signal-3' }),
    lock(5, 'album', 'manual', { name: 'まだ朝じゃない' }),
    lock(6, 'artist', 'manual', { name: 'ソラノ星人' }),
    lock(7, 'field', 'undo', { field: 'album', videoId: 'smp-sea' }),
    // the locked songs of Duplicates
    lock(8, 'song', 'manual', { videoId: 'smp-signal-3' }),
    lock(9, 'song', 'manual', { videoId: 'smp-sea' }),
];

let changeId = 1000;

const change = (
    fieldName: string,
    before: CleanupValue,
    after: CleanupValue,
    source: null | string,
    score: null | number,
    undone: null | number = null,
) => {
    changeId += 1;
    return { field: fieldName, id: changeId, new: after, old: before, score, source, undone };
};

const historySong = (videoId: string, changes: ReturnType<typeof change>[]) => {
    const { artist, title } = song(videoId);
    return { artist, changes, title, video_id: videoId };
};

const run = (
    id: string,
    trigger: string,
    state: CleanupRun['state'],
    started: number,
    counts: { applied: number; done: number; reviewed: number; total: number },
    extra: Partial<CleanupRun> = {},
): CleanupRun => ({
    current: null,
    errors: 0,
    finished: started + 340,
    id,
    note: null,
    started,
    state,
    trigger,
    ...counts,
    ...extra,
});

const historyRuns = (all: boolean): HistoryRun[] => {
    changeId = 1000;
    const runs: HistoryRun[] = [
        {
            ...run('sample-run-today', 'manual', 'done', minutesAgo(25), {
                applied: 9,
                done: 412,
                reviewed: 18,
                total: 412,
            }),
            songs: [
                historySong('smp-compass', [
                    change('title', 'Compass ', 'Compass', 'musicbrainz', 96),
                    change('date', null, '2020', 'musicbrainz', 96),
                    change('genre', 'jpop', 'J-Pop', 'lastfm', 90),
                ]),
                historySong('smp-rain', [
                    change('artist', 'hollow fox feat.ルナ', 'hollow fox', 'musicbrainz', 95),
                    change(
                        'artists',
                        ['hollow fox feat.ルナ'],
                        ['hollow fox', 'ルナ'],
                        'musicbrainz',
                        95,
                    ),
                    change(
                        'cover',
                        coverFile(360, 38_000),
                        coverFile(1200, 412_000),
                        'coverart',
                        95,
                    ),
                    change('album_source', 'title', 'single', 'musicbrainz', 95),
                ]),
                historySong('smp-signal-1', [
                    change('title', 'Signal Fire＃', 'Signal Fire#', 'deezer', 92),
                    change('track', null, 5, 'musicbrainz', 92, minutesAgo(10)),
                ]),
            ],
        },
        {
            ...run('sample-run-downloads', 'download', 'download', daysAgo(1), {
                applied: 6,
                done: 3,
                reviewed: 0,
                total: 3,
            }),
            songs: [
                historySong('smp-shiori-08', [
                    change('album', 'さよなら', '灯台の手紙', 'musicbrainz', 93),
                    change('track', null, 8, 'musicbrainz', 93),
                    change('album_source', 'title', 'album', 'musicbrainz', 93),
                ]),
                historySong('smp-sunny', [
                    change('album', 'ひなたぼっこ♡', '知らない駅', 'musicbrainz', 90),
                    change('track', null, 2, 'musicbrainz', 90),
                    change('cover', coverFile(360), coverFile(1000), 'deezer', 90),
                ]),
            ],
        },
        {
            ...run('sample-run-join', 'join', 'done', daysAgo(2), {
                applied: 6,
                done: 2,
                reviewed: 0,
                total: 2,
            }),
            songs: [
                historySong('smp-birds', [
                    change('mb_albumid', 'rel-lowtide-old', 'rel-lowtide', null, null),
                    change('date', '2019', '2018', null, null),
                    change('releasedate', '2019-07-24', '2018-01-01', null, null),
                    change('albumartist', 'GlassHarbor', 'Glass Harbor', null, null),
                ]),
                historySong('smp-puppet', [
                    change('mb_albumid', 'rel-lowtide-old', 'rel-lowtide', null, null),
                    change('date', '2019', '2018', null, null),
                    change('albumartist', 'GlassHarbor', 'Glass Harbor', null, null),
                ]),
            ],
        },
        {
            ...run('sample-run-daily', 'daily', 'done', daysAgo(4), {
                applied: 2,
                done: 37,
                reviewed: 3,
                total: 37,
            }),
            songs: [
                historySong('smp-daybreak', [
                    change('artist', 'ゆずは / Yuzuha', 'ゆずは', 'musicbrainz', 94, daysAgo(3)),
                    change('date', null, '2020', 'musicbrainz', 94, daysAgo(3)),
                ]),
            ],
        },
    ];
    if (!all) return runs;
    return [
        ...runs,
        {
            ...run('sample-run-old', 'manual', 'done', daysAgo(60), {
                applied: 1,
                done: 1204,
                reviewed: 40,
                total: 1204,
            }),
            songs: [historySong('smp-tide', [change('genre', null, 'J-Pop', 'lastfm', 91)])],
        },
    ];
};

// --- runs and summary --------------------------------------------------------------------------------------------

const RUN_TOTAL = 412;

const SOURCES = [
    'musicbrainz',
    'acoustid',
    'coverart',
    'deezer',
    'itunes',
    'lastfm',
    'wikidata',
    'discogs',
    'qqmusic',
    'netease',
];

const sourceHealth = (down: string[] = []) =>
    Object.fromEntries(
        SOURCES.map((name) => [
            name,
            {
                down: down.includes(name),
                failures: down.includes(name) ? 5 : 0,
                paused: down.includes(name),
            },
        ]),
    );

const latestRun = (scenario: SampleScenario): CleanupRun | null => {
    const started = minutesAgo(25);
    const finished = { applied: 9, done: RUN_TOTAL, reviewed: 18, total: RUN_TOTAL };
    switch (scenario) {
        case 'empty':
        case 'unreachable':
            return null;
        case 'failed':
            return run(
                'sample-run-today',
                'manual',
                'failed',
                started,
                {
                    ...finished,
                    done: 188,
                },
                { note: 'failed: database is locked' },
            );
        case 'nothing':
            return run('sample-run-nothing', 'daily', 'done', started, {
                applied: 0,
                done: 0,
                reviewed: 0,
                total: 0,
            });
        case 'running':
            return run(
                'sample-run-today',
                'manual',
                'running',
                minutesAgo(4),
                {
                    ...finished,
                    applied: 3,
                    done: 152,
                    reviewed: 7,
                },
                { current: 'Glass Harbor - Open Sea (Demo Version)', finished: null },
            );
        case 'sourcesDown':
            return run('sample-run-today', 'manual', 'done', started, finished, {
                errors: 4,
                note: { retry: 23, sources: sourceHealth(['deezer', 'lastfm']) },
            });
        case 'starting':
            return run(
                'sample-run-today',
                'manual',
                'running',
                minutesAgo(0),
                {
                    applied: 0,
                    done: 0,
                    reviewed: 0,
                    total: 0,
                },
                { finished: null },
            );
        case 'stopped':
            return run('sample-run-today', 'manual', 'stopped', started, {
                ...finished,
                done: 120,
            });
        default:
            return run('sample-run-today', 'manual', 'done', started, finished, {
                note: { sources: sourceHealth() },
            });
    }
};

/** What each list holds in a scenario: nothing in a clean library, everything otherwise. */
const isEmpty = (scenario: SampleScenario) => scenario === 'empty';

export const sampleSummary = (scenario: SampleScenario): CleanupSummary => {
    const runNow = latestRun(scenario);
    const running = runNow?.state === 'running';
    const empty = isEmpty(scenario);
    const songs = empty ? [] : songCards();
    const albums = empty ? [] : albumCards();
    const duplicates = empty ? 0 : duplicateGroups().length + albumSplits().length;
    const artists = empty ? 0 : artistItems().filter((a) => a.state !== 'fixed').length;
    const repairs = empty ? 0 : repairItems().length;
    return {
        albums: albums.length,
        artists,
        attention: songs.length + albums.length + duplicates + artists + repairs,
        checked: empty ? 0 : 1204,
        duplicates,
        keys: {
            acoustid_key: true,
            acoustid_user_key: true,
            discogs_token: false,
            lastfm_key: true,
        },
        locked: empty ? 0 : locks().length,
        missing: empty ? 0 : missingItems().length,
        repairs,
        review: songs.length,
        sources: sourceHealth(scenario === 'sourcesDown' ? ['deezer', 'lastfm'] : []),
        status: {
            fpcalc: true,
            guard: true,
            last_finished: running ? null : (runNow?.finished ?? null),
            run: runNow,
            running,
        },
    };
};

export const sampleReview = (scenario: SampleScenario) => ({
    items: isEmpty(scenario) ? [] : [...songCards(), ...albumCards()],
});

/** `apart`: songs said to be no duplicate of their group. */
export const sampleDuplicates = (scenario: SampleScenario, apart: Set<string>) =>
    isEmpty(scenario)
        ? { albums: [], apart: true, groups: [] }
        : {
              albums: albumSplits(),
              apart: true,
              groups: duplicateGroups()
                  .map((group) => {
                      const songs = group.songs.filter((s) => !apart.has(s.video_id));
                      const keep = songs.some((s) => s.video_id === group.keep)
                          ? group.keep
                          : (songs[0]?.video_id ?? null);
                      return { ...group, keep, songs };
                  })
                  .filter((group) => group.songs.length > 1),
          };

export const sampleMissing = (scenario: SampleScenario) => ({
    items: isEmpty(scenario) ? [] : missingItems(),
});

/** The missing tracks without the ones answered (recording: answer); an answered "have" counts as yours. */
export const sampleAlbumsMissing = (
    scenario: SampleScenario,
    answers: Map<string, 'have' | 'hide'>,
) => ({
    albums: isEmpty(scenario)
        ? []
        : albumsMissing()
              .map((album) => ({
                  ...album,
                  have:
                      album.have +
                      album.missing.filter((t) => answers.get(t.recording) === 'have').length,
                  missing: album.missing.filter((t) => !answers.has(t.recording)),
              }))
              .filter((album) => album.missing.length > 0),
    answered: isEmpty(scenario) ? 0 : answers.size,
});

export const sampleSongSearch = (q: string) => {
    const items = SONG_LIST.filter(([, title, artist]) =>
        `${title} ${artist}`.toLowerCase().includes(q.toLowerCase()),
    ).map(([video_id, title, artist, album, duration]) => ({
        album,
        artist,
        duration,
        title,
        video_id,
    }));
    return { items, total: items.length };
};

export const sampleArtists = (scenario: SampleScenario): ArtistCheckList => {
    const status: ArtistCheckList['status'] =
        scenario === 'running'
            ? { current: 'つきしろ', done: 3, running: true, total: 9 }
            : scenario === 'failed'
              ? {
                    error: 'Deezer did not answer: HTTP 503',
                    finished: minutesAgo(20),
                    running: false,
                }
              : { finished: minutesAgo(40), running: false };
    return { items: isEmpty(scenario) ? [] : artistItems(), status };
};

export const sampleHistory = (scenario: SampleScenario, all: boolean) => ({
    runs: isEmpty(scenario) ? [] : historyRuns(all),
});

export const sampleLocks = (scenario: SampleScenario) => ({
    locks: isEmpty(scenario) ? [] : locks(),
});

export const sampleRepairs = (scenario: SampleScenario) => ({
    items: isEmpty(scenario) ? [] : repairItems(),
});

export const sampleUploaders = (scenario: SampleScenario) =>
    isEmpty(scenario)
        ? { rules: [], suggestions: [] }
        : { rules: uploaderRules(), suggestions: uploaderSuggestions() };

export const sampleRunStarted = (): CleanupRun => latestRun('starting') as CleanupRun;

// --- the tour ----------------------------------------------------------------------------------------------------

/** What Library Health holds while its tour runs: two of each, so the screen stays easy to read. */
export const tourHealth: Record<string, () => unknown> = {
    '/cleanup/history': () => {
        const [latest] = historyRuns(false);
        return { runs: [{ ...latest, songs: latest.songs.slice(0, 2) }] };
    },
    '/cleanup/locks': () => ({
        locks: locks().filter((entry) => entry.video_id === 'smp-daybreak' || entry.id === 7),
    }),
    '/cleanup/review': () => ({
        items: songCards().filter((card) => ['smp-boats', 'smp-sea'].includes(card.video_id)),
    }),
    '/cleanup/summary': (): CleanupSummary => ({
        ...sampleSummary('done'),
        albums: 0,
        artists: 1,
        attention: 4,
        duplicates: 1,
        locked: 2,
        missing: 1,
        repairs: 0,
        review: 2,
    }),
};

// --- settings and the rest ---------------------------------------------------------------------------------------

export const sampleSettings = (scenario: SampleScenario): CleanupSettings => ({
    album_names: 'original',
    apply_at: 90,
    auto_apply: scenario !== 'firstRun',
    // the state picker asks the auto-fix question itself, each time First run is picked
    auto_apply_set: true,
    cover_log_mb: 500,
    daily: true,
    display: 'both',
    download_albums: true,
    keep_feat: false,
    keys: { acoustid_key: true, acoustid_user_key: true, discogs_token: false, lastfm_key: true },
    listening: true,
    review_at: 60,
    sources: Object.fromEntries(SOURCES.map((name) => [name, name !== 'discogs'])),
});

export const sampleListening = (): ListeningSummary => ({
    completes: 1290,
    events: 1834,
    first: daysAgo(48),
    last: minutesAgo(3),
    on: true,
    plays: 1502,
    skips: 212,
});

export const sampleSelfTest = (): { checks: SelfTestCheck[] } => ({
    checks: [
        { detail: 'Answered in 0.4 s.', seconds: 0.4, source: 'musicbrainz', state: 'ok' },
        { detail: 'Key accepted.', seconds: 0.6, source: 'acoustid', state: 'ok' },
        { detail: 'fpcalc 1.5.1 found.', source: 'fpcalc', state: 'ok' },
        { detail: 'HTTP 503 Service Unavailable', seconds: 10, source: 'deezer', state: 'failed' },
        { detail: 'No token set.', source: 'discogs', state: 'skipped' },
        { detail: 'Answered in 1.9 s.', seconds: 1.9, source: 'qqmusic', state: 'ok' },
    ],
});

export const sampleSearchArtists = (): { items: SearchArtist[] } => ({
    items: [
        { country: 'JP', id: MB_SHIORI, name: '北野しおり', type: 'Person' },
        {
            country: 'JP',
            id: 'b0000002-0000-4000-8000-000000000000',
            name: 'Glass Harbor',
            type: 'Person',
        },
        {
            country: 'FR',
            id: 'b0000009-0000-4000-8000-000000000000',
            name: 'Shiori',
            type: 'Group',
        },
    ],
});

const searchRelease = (
    id: string,
    title: string,
    date: string,
    type: string,
    tracks: number,
    secondary: string[] = [],
): SearchRelease => ({
    artist: '北野しおり',
    date,
    id,
    primary_type: type,
    secondary_types: secondary,
    title,
    track_count: tracks,
});

export const sampleSearchReleases = (): { items: SearchRelease[] } => ({
    items: [
        searchRelease(LETTERS, '灯台の手紙', '2021-06-01', 'Album', 8),
        searchRelease('rel-mise', '夕凪の町', '2022-03-01', 'Album', 15, ['Compilation']),
        searchRelease('rel-produce', 'はじまりEP', '2019-05-01', 'EP', 3),
        searchRelease('rel-mada', 'まだ朝じゃない', '2020-08-01', 'EP', 4),
        searchRelease('rel-mado', '窓辺の続き', '2023-01-01', 'Album', 9),
    ],
});

/** Glass Harbor has too many releases to list; any other artist lists them. */
export const sampleArtistReleases = (artistId: string) =>
    artistId.startsWith('b0000002')
        ? { items: [], too_many: true }
        : { ...sampleSearchReleases(), too_many: false };
