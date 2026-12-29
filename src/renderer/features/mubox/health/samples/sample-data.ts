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
 * Made-up Library Health data in the shapes the backend sends, with names, scripts and lengths from a real
 * library (中村さんそ, 鬱P, voice synth songs), so every screen can be looked at without a run.
 */

export const SAMPLE_PREFIX = 'smp-';

type Song = [id: string, title: string, artist: string, album: null | string, seconds: number];

const SONG_LIST: Song[] = [
    ['smp-86', 'Dasu - ８６ ft. GUMI/Kagamine Len【Original/Tagalog】', 'Dasu', null, 203],
    ['smp-abelia', 'アベリア', 'ButteryandBubbly', 'アベリア', 214],
    ['smp-aishigure', '藍時雨', 'aqu3ra', '藍時雨', 197],
    ['smp-anta', 'アンタに言ってんの！！！', 'ぴーなた', null, 156],
    ['smp-anti-1', 'アンチクロロベンゼン', '鬱P', 'GREATEST SHITS', 251],
    ['smp-anti-2', 'アンチクロロベンゼン', '鬱P', 'GREATEST SHITS', 251],
    ['smp-anti-3', 'アンチクロロベンゼン', 'Utsu-P', null, 252],
    ['smp-chouso', '鳥葬', '鬱P', 'DIARRHEA', 240],
    [
        'smp-clip',
        'C.L.I.P. / 初音ミク - Mi7s3 (あたたかい水族館REMIX)',
        'あたたかい水族館',
        null,
        188,
    ],
    ['smp-dogma', 'DOGMA', '鬱P', 'GREATEST SHITS', 233],
    ['smp-doll', 'ドール', '鬱P', 'DIARRHEA', 200],
    ['smp-doro', 'どろあまちゅ♡', '中村さんそ', '中村さんそがわからない', 165],
    ['smp-first-1', 'First Love', '宇多田ヒカル', 'First Love', 257],
    ['smp-first-2', 'First Love (2022 Remastered)', '宇多田ヒカル', 'First Love', 259],
    ['smp-flower', 'Flower', 'なちぴ', 'Flower', 222],
    ['smp-fuwari', 'ふわり', '中村さんそ', '中村さんそに魅せられて', 230],
    ['smp-gravity', 'in the gravity', '中村さんそ', '中村さんそをプロデュースEP', 222],
    ['smp-kanran', '観覧車から見つけてね', '中村さんそ', '中村さんそに触れないで', 292],
    [
        'smp-long',
        'どうしようもない夜に君の名前を呼んでしまうのは誰のせいでもないけれど (feat. 可不) [Official Music Video]',
        'ナユタン星人',
        '銀河の果てで待ち合わせしようって約束したのに君はまだ来ない',
        318,
    ],
    ['smp-machigaeta', 'まちがえた / 初音ミク', 'あたたかい水族館', null, 179],
    ['smp-sanso-01', 'ひみつのうた', '中村さんそ', 'ひみつのうた', 188],
    ['smp-sanso-03', 'ないしょ', '中村さんそ', 'ないしょ', 281],
    ['smp-sanso-04', 'よる', '中村さんそ', null, 282],
    ['smp-sanso-08', 'さよなら', '中村さんそ', '中村さんそを秘密にしてて', 290],
    ['smp-shit-01', 'Shit 1', '鬱P', 'GREATEST SHITS', 155],
    ['smp-shit-02', 'Shit 2', '鬱P', 'GREATEST SHITS', 160],
    ['smp-shit-03', 'Shit 3', '鬱P', 'GREATEST SHITS', 165],
    [
        'smp-sky',
        '【Hatsune Miku】- Sky Burial (CD-R Version) 【Utsu-P】',
        '鬱P / Utsu-P',
        null,
        245,
    ],
    ['smp-sweety', 'sweety girl', '中村さんそ', '中村さんそをプロデュースEP', 201],
    ['smp-utada', 'First Love', '宇多田ヒカル', 'First Love', 257],
    ['smp-wave', 'Hanatan - WAVE', '「永遠」EIENMUSIC', null, 241],
    ['smp-yume-01', '夢の続き', '中村さんそ', '中村さんそと夢の続きで', 200],
    ['smp-yume-02', '星空', '中村さんそ', 'Nakamura Sanso to Yume no Tsuzuki de', 210],
    ['smp-yume-05', 'can not tell anyone', '中村さんそ', '誰にも言えないけど', 250],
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

const MB_SANSO = 'b0000001-0000-4000-8000-000000000000';
const HIMITSU = 'rel-himitsu-4f0d-9a1b-3c2e5d6f7a80';
const HIMITSU_GROUP = 'rg-himitsu-77aa-4c1d-8e2f-90ab12cd34ef';

/** The songs of 中村さんそを秘密にしてて that share the album's changes: one album group card. */
const himitsuCard = (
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
                [opt('中村さんそを秘密にしてて', 'musicbrainz', 88)],
                single ? 'single' : 'score',
            ),
            albumartist: field(null, [opt('中村さんそ', 'musicbrainz', 88)]),
            cover: field(coverFile(480), [cover(1200, 'coverart', 88), cover(1000, 'deezer', 74)]),
            date: field(null, [opt('2021', 'musicbrainz', 88)]),
            mb_albumid: field(null, [opt(HIMITSU, 'musicbrainz', 88)]),
            mb_releasegroupid: field(null, [opt(HIMITSU_GROUP, 'musicbrainz', 88)]),
            mb_trackid: field(null, [
                opt(`8c1f${track}a20-51d3-4f0e-b8c7-2a9e6d4c1b0${track}`, 'musicbrainz', 97),
            ]),
            track: field(null, [opt(track, 'musicbrainz', 88)]),
        },
        match: {
            album: '中村さんそを秘密にしてて',
            release: HIMITSU,
            score: 88,
            title: song(videoId).title,
            via: 'album',
        },
        notes: [],
        releases: [
            release(HIMITSU, '中村さんそを秘密にしてて', 'Album', '2021', track, 8),
            release('rel-hs', 'ひみつのシングル集', 'EP', '2021', 1, 3),
        ],
    });

const songCards = (): SongReviewItem[] => [
    // a song nothing identified: its YouTube title read as title, artist and singers, all guesses
    songCard(
        101,
        'smp-sky',
        {
            acoustid: { state: 'unknown' },
            fields: {
                artist: field('鬱P / Utsu-P', [opt('鬱P', 'title', 60, true)], 'title reading'),
                artists: field(
                    ['鬱P / Utsu-P'],
                    [opt(['鬱P', '初音ミク'], 'title', 60, true)],
                    'title reading',
                ),
                genre: field(null, [opt('Vocaloid', 'musicbrainz', 60, true)], 'artist genre'),
                title: field(
                    '【Hatsune Miku】- Sky Burial (CD-R Version) 【Utsu-P】',
                    [opt('Sky Burial (CD-R Version)', 'title', 60, true)],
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
    songCard(102, 'smp-abelia', {
        acoustid: { score: 94, state: 'matched' },
        fields: {
            acoustid_id: field(null, [opt('9f2c7e14-3b6a-4d58-a0e1-7c4b2d9f6a35', 'acoustid', 94)]),
            album_source: field('title', [opt('single', 'musicbrainz', 94)]),
            artist: field('ButteryandBubbly', [
                opt('Aliey:S', 'musicbrainz', 94),
                opt('Aliey:S feat. 初音ミク', 'deezer', 81),
                opt('ButteryandBubbly', 'itunes', 40, true),
            ]),
            artists: field(['ButteryandBubbly'], [opt(['Aliey:S', '初音ミク'], 'musicbrainz', 94)]),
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
        match: { album: 'アベリア', score: 94, title: 'アベリア', via: 'fingerprint' },
        notes: [],
        releases: [
            release('rel-abelia', 'アベリア', 'Single', '2021', 1, 2),
            release('rel-vocacolle', 'VOCALOID COLLECTION 2021 Spring', 'Album', '2021', 14, 32, [
                'Compilation',
            ]),
        ],
    }),
    himitsuCard(103, 'smp-sanso-01', 1, 'ひみつのうた', true),
    himitsuCard(104, 'smp-sanso-03', 3, 'ないしょ', true),
    himitsuCard(105, 'smp-sanso-04', 4, null, false),
    // matched by name only, weak fingerprint: title cut down, three artists
    songCard(
        106,
        'smp-86',
        {
            acoustid: { score: 41, state: 'weak' },
            fields: {
                artists: field(
                    ['Dasu'],
                    [opt(['Dasu', 'GUMI', 'Kagamine Len'], 'title', 58, true)],
                ),
                genre: field(null, [
                    opt('Vocaloid', 'lastfm', 58),
                    opt('Pop', 'deezer', 52),
                    opt('Electronic', 'itunes', 50, true),
                ]),
                title: field('Dasu - ８６ ft. GUMI/Kagamine Len【Original/Tagalog】', [
                    opt('８６', 'musicbrainz', 58),
                    opt('86', 'deezer', 55),
                ]),
            },
            match: { score: 58, title: '８６', via: 'search' },
            notes: [],
            releases: [release('rel-86', '８６', 'Single', '2022', 1, 1)],
        },
        { album: null },
    ),
    // a genre it already has: the other one waits
    songCard(107, 'smp-flower', {
        acoustid: { state: 'no_recording' },
        fields: {
            artist: field('なちぴ', [opt('なちぴ (nachipi)', 'deezer', 66)]),
            genre: field(
                'J-Pop',
                [opt('Vocaloid', 'lastfm', 82), opt('Rock', 'discogs', 61)],
                'has genre',
            ),
        },
        match: { album: 'Flower', score: 82, title: 'Flower', via: 'isrc' },
        notes: [],
        releases: [release('rel-flower', 'Flower', 'Single', '2020', 1, 1)],
    }),
    // two of your songs fit these tracks: the track number waits for a look
    songCard(108, 'smp-kanran', {
        acoustid: { score: 99, state: 'matched' },
        fields: {
            artists: field(['中村さんそ'], [opt(['中村さんそ', 'てんひなた'], 'musicbrainz', 92)]),
            track: field(
                null,
                [opt(5, 'musicbrainz', 70), opt(4, 'musicbrainz', 68)],
                'unsure track',
            ),
        },
        match: {
            album: '中村さんそに触れないで',
            score: 92,
            title: '観覧車から見つけてね',
            via: 'album',
        },
        notes: [],
        releases: [
            release('rel-fure', '中村さんそに触れないで', 'Album', '2024', 5, 5),
            release('rel-fure-dx', '中村さんそに触れないで (Deluxe)', 'Album', '2024', 5, 12),
        ],
    }),
    // a genre from its artist only; the fingerprint tool is missing
    songCard(
        109,
        'smp-machigaeta',
        {
            acoustid: { state: 'no_fpcalc' },
            fields: {
                artists: field(
                    ['あたたかい水族館'],
                    [opt(['あたたかい水族館', '初音ミク'], 'title', 60, true)],
                    'title reading',
                ),
                genre: field(null, [opt('Vocaloid', 'musicbrainz', 60, true)], 'artist genre'),
                title: field(
                    'まちがえた / 初音ミク',
                    [opt('まちがえた', 'title', 60, true)],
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
    songCard(110, 'smp-utada', {
        acoustid: { detail: 'HTTP 503', state: 'error' },
        fields: {
            albumartist_sort: field(null, [opt('Utada Hikaru', 'musicbrainz', 90)]),
            artist_sort: field(null, [opt('Utada Hikaru', 'musicbrainz', 90)]),
            cover: field(coverFile(640), [
                cover(1200, 'coverart', 90, BROKEN_PICTURE),
                cover(1000, 'deezer', 84),
            ]),
            mb_albumartistid: field(null, [
                opt('6fd3c5a1-8e0b-4c2f-9d6a-1b7e3f5c0a92', 'musicbrainz', 90),
            ]),
        },
        match: { album: 'First Love', score: 90, title: 'First Love', via: 'isrc' },
        notes: [],
        releases: [
            release('rel-firstlove', 'First Love', 'Album', '1999', 7, 11),
            release(
                'rel-firstlove-15',
                'First Love (15th Anniversary Edition)',
                'Album',
                '2014',
                7,
                22,
            ),
            release(
                'rel-utada-best',
                'Utada Hikaru SINGLE COLLECTION VOL.1',
                'Album',
                '2004',
                4,
                15,
                ['Compilation'],
            ),
        ],
    }),
    // the "other" kind: compilation flag and disc; no AcoustID key
    songCard(
        111,
        'smp-anta',
        {
            acoustid: { state: 'no_key' },
            fields: {
                artist: field('ぴーなた', [opt('ぴーなた feat. 重音テト', 'deezer', 76)]),
                comp: field(false, [opt(true, 'musicbrainz', 76)]),
                disc: field(null, [opt(2, 'musicbrainz', 76)]),
                title: field('アンタに言ってんの！！！', [
                    opt('アンタに言ってんの!!!', 'deezer', 76),
                ]),
            },
            match: { album: 'UTAU Compilation vol.3', score: 76, via: 'search' },
            notes: [],
            releases: [
                release('rel-utau3', 'UTAU Compilation vol.3', 'Album', '2023', 9, 24, [
                    'Compilation',
                ]),
            ],
        },
        { album: null },
    ),
    // very long names, and an older card that does not say what AcoustID answered
    songCard(112, 'smp-long', {
        fields: {
            album: field('銀河の果てで待ち合わせしようって約束したのに君はまだ来ない', [
                opt(
                    '銀河の果てで待ち合わせしようって約束したのに君はまだ来ない (Special Edition)',
                    'musicbrainz',
                    71,
                ),
            ]),
            artist_sort: field(null, [opt('Nayutan Seijin', 'musicbrainz', 71)]),
            title: field(
                'どうしようもない夜に君の名前を呼んでしまうのは誰のせいでもないけれど (feat. 可不) [Official Music Video]',
                [
                    opt(
                        'どうしようもない夜に君の名前を呼んでしまうのは誰のせいでもないけれど (feat. 可不)',
                        'musicbrainz',
                        71,
                    ),
                    opt(
                        'Doushiyoumonai Yoru ni Kimi no Namae wo Yonde Shimau no wa Dare no Sei demo Nai Keredo',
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
        'smp-clip',
        {
            acoustid: { state: 'unreadable' },
            fields: {
                artist: field(
                    'あたたかい水族館',
                    [opt('Mi7s3', 'title', 60, true)],
                    'title reading',
                ),
                title: field(
                    'C.L.I.P. / 初音ミク - Mi7s3 (あたたかい水族館REMIX)',
                    [opt('C.L.I.P. (あたたかい水族館REMIX)', 'title', 60, true)],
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
    songCard(114, 'smp-yume-05', {
        acoustid: { state: 'bad_key' },
        fields: {
            album: field('誰にも言えないけど', [
                opt('中村さんそと夢の続きで', 'musicbrainz', 86),
                opt('誰にも言えないけど', 'musicbrainz', 80),
            ]),
            title: field('can not tell anyone', [opt('誰にも言えないけど', 'musicbrainz', 86)]),
            track: field(null, [opt(6, 'musicbrainz', 86)]),
        },
        match: {
            album: '中村さんそと夢の続きで',
            score: 86,
            title: '誰にも言えないけど',
            via: 'album',
        },
        notes: [],
        releases: [
            release('rel-yume', '中村さんそと夢の続きで', 'Album', '2023', 6, 9),
            release('rel-daremo', '誰にも言えないけど', 'Single', '2022', 1, 1),
        ],
    }),
    // AcoustID is turned off
    songCard(115, 'smp-wave', {
        acoustid: { state: 'off' },
        fields: {
            artist: field(
                '「永遠」EIENMUSIC',
                [opt('Hanatan', 'title', 60, true)],
                'title reading',
            ),
            title: field('Hanatan - WAVE', [opt('WAVE', 'title', 60, true)], 'title reading'),
        },
        match: null,
        notes: [],
        releases: [],
    }),
    // another album with a Latin name: its name, track, year and cover wait together
    songCard(116, 'smp-fuwari', {
        acoustid: { score: 97, state: 'matched' },
        fields: {
            album: field(
                '中村さんそに魅せられて',
                [opt('Lemonade Candy', 'musicbrainz', 95)],
                'other album',
            ),
            date: field(null, [opt('2021', 'musicbrainz', 95)], 'other album'),
            mb_albumid: field(null, [opt('rel-lemonade-7d2e', 'musicbrainz', 95)], 'other album'),
            track: field(null, [opt(4, 'musicbrainz', 95)], 'other album'),
        },
        match: {
            album: 'Lemonade Candy',
            score: 95,
            title: 'ふわり',
            via: 'search',
        },
        notes: [],
        releases: [release('rel-lemonade-7d2e', 'Lemonade Candy', 'Album', '2021', 4, 12)],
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
    albumCard(201, 'smp-sweety', {
        blocked: ['smp-gravity'],
        current: '中村さんそをプロデュースEP',
        folder: '中村さんそ/中村さんそをプロデュースEP',
        proposed: '中村さんそに魅せられて',
        score: 86,
        songs: ['smp-sweety', 'smp-gravity', 'smp-fuwari'],
        split: ['smp-fuwari'],
        tracks: {
            'smp-gravity': albumTrack('smp-gravity', 2, 'in the gravity', 222),
            'smp-sweety': albumTrack('smp-sweety', 1, 'sweety girl', 201),
        },
        values: {
            'smp-gravity': {
                albumartist: '中村さんそ',
                date: '2022-03-01',
                mb_albumid: 'rel-mise',
            },
            'smp-sweety': { albumartist: '中村さんそ', date: '2022-03-01', mb_albumid: 'rel-mise' },
        },
    }),
    // only the song lengths fit
    albumCard(202, 'smp-shit-01', {
        blocked: [],
        by: 'length',
        current: '鬱P Best',
        folder: '鬱P/鬱P Best',
        proposed: 'GREATEST SHITS',
        score: 64,
        songs: ['smp-shit-01', 'smp-shit-02', 'smp-shit-03', 'smp-dogma'],
        split: [],
        tracks: {
            'smp-dogma': albumTrack('smp-dogma', 11, 'DOGMA', 234),
            'smp-shit-01': albumTrack('smp-shit-01', 1, 'Shit 1', 155),
            'smp-shit-02': albumTrack('smp-shit-02', 2, 'Shit 2', 160),
            'smp-shit-03': albumTrack('smp-shit-03', 3, 'Shit 3', 166),
        },
        values: {
            'smp-dogma': { albumartist: '鬱P', date: '2020-04-01', genre: 'Vocaloid' },
            'smp-shit-01': { albumartist: '鬱P', date: '2020-04-01', genre: 'Vocaloid' },
            'smp-shit-02': { albumartist: '鬱P', date: '2020-04-01', genre: 'Noise' },
            'smp-shit-03': { albumartist: '鬱P', date: '2020-04-01', genre: 'Vocaloid' },
        },
    }),
    // songs with no album yet
    albumCard(203, 'smp-yume-01', {
        blocked: [],
        current: null,
        folder: '中村さんそ',
        proposed: '中村さんそと夢の続きで',
        score: 91,
        songs: ['smp-yume-01', 'smp-yume-02'],
        split: [],
        tracks: {
            'smp-yume-01': albumTrack('smp-yume-01', 1, '夢の続き', 200),
            'smp-yume-02': albumTrack('smp-yume-02', 2, '星空', 210),
        },
        values: {
            'smp-yume-01': { album_source: 'album', albumartist: '中村さんそ', date: '2023-01-01' },
            'smp-yume-02': { album_source: 'album', albumartist: '中村さんそ', date: '2023-01-01' },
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
        keep: 'smp-anti-1',
        kind: 'copies',
        songs: [
            dupSong('smp-anti-1', 'opus', 160),
            dupSong('smp-anti-3', 'aac', 128, true),
            dupSong('smp-anti-2', 'aac', 256, false, false),
        ],
    },
    {
        keep: 'smp-first-2',
        kind: 'possible',
        songs: [dupSong('smp-first-1', 'aac', 128), dupSong('smp-first-2', 'opus', 160)],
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
        album: '中村さんそと夢の続きで',
        albumartist: '中村さんそ',
        differ: ['mb_albumid'],
        parts: 2,
        safe: true,
        songs: [
            splitSong('smp-yume-01', 1, { mb_albumid: 'rel-yume-9c3e-4b7a-a1d2-6f8e0b4c2d15' }),
            splitSong('smp-yume-02', 2, {
                mb_albumid: 'rel-yume-latn-1e5f-4d0b-8c9a-3b2f7e6d1a04',
            }),
        ],
    },
    {
        album: 'DIARRHEA',
        albumartist: '鬱P',
        differ: ['date', 'mb_releasegroupid'],
        parts: 3,
        safe: false,
        songs: [
            splitSong('smp-chouso', 1, {
                date: '2018',
                mb_releasegroupid: 'rg-diarrhea-5a1b-4c2d',
            }),
            splitSong('smp-doll', 2, { date: '2019', mb_releasegroupid: 'rg-diarrhea-5a1b-4c2d' }),
            splitSong('smp-sky', 3, { date: null, mb_releasegroupid: 'rg-cdr-0f9e-4d8c' }, true),
        ],
    },
];

// --- missing info ------------------------------------------------------------------------------------------------

const missingItem = (videoId: string, missing: string[]): MissingItem => {
    const { album, artist, title } = song(videoId);
    return { album, artist, missing, title, video_id: videoId };
};

const missingItems = (): MissingItem[] => [
    missingItem('smp-sky', ['cover', 'year', 'genre']),
    missingItem('smp-machigaeta', ['year', 'genre']),
    missingItem('smp-clip', ['genre']),
    missingItem('smp-long', ['cover']),
    missingItem('smp-wave', ['year']),
    missingItem('smp-anta', ['cover', 'genre']),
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
        cover: picture('himitsu', '♪'),
        have: 4,
        missing: [
            missingTrack(2, 'あさ', 211),
            missingTrack(5, 'かぜ', 236, null, {
                album: null,
                title: 'かぜ',
                video_id: 'smp-flower',
            }),
            missingTrack(6, 'あめ', 244, {
                album: 'ひみつのシングル集',
                title: 'あめ (single ver.)',
                video_id: 'smp-sanso-08',
            }),
            missingTrack(7, 'ゆき', 252),
        ],
        release: HIMITSU,
        title: '中村さんそを秘密にしてて',
        tracks: 8,
        yt_album: '中村さんそを秘密にしてて',
    },
    {
        cover: picture('greatest', 'G'),
        have: 4,
        missing: Array.from({ length: 17 }, (_, i) =>
            missingTrack(i + 4 + (i >= 7 ? 1 : 0), `Shit ${i + 4 + (i >= 7 ? 1 : 0)}`, 170 + 5 * i),
        ),
        release: 'rel-greatest',
        title: 'GREATEST SHITS',
        tracks: 21,
        yt_album: '鬱P Best',
    },
];

// --- artists -----------------------------------------------------------------------------------------------------

const artistItems = (): ArtistCheckItem[] => [
    {
        checked: minutesAgo(40),
        data: {
            current: {
                biography: 'Sanso is a French electronic duo formed in Lyon in 2014.',
                image: picture('deezer-sanso', 'S'),
                link: 'https://www.deezer.com/artist/0',
                uploaded: false,
            },
            navidrome: { fans: 12, id: '0', name: 'Sanso' },
            right: { commons: null, deezer: null, mbid: MB_SANSO, name: 'Nakamura Sanso' },
            suggested: {
                biography: { lang: 'ja', text: '中村さんそは日本の音楽プロデューサー。' },
                image: picture('wiki-sanso', '中'),
                image_source: 'wikimedia',
            },
        },
        fixed: null,
        id: 'ar-sanso',
        mbid: MB_SANSO,
        name: '中村さんそ',
        state: 'wrong',
    },
    {
        checked: minutesAgo(40),
        data: {
            current: { biography: null, image: null, link: null, uploaded: false },
            suggested: {
                biography: null,
                image: picture('deezer-tenhinata', 'て'),
                image_source: 'deezer',
            },
        },
        fixed: null,
        id: 'ar-tenhinata',
        mbid: null,
        name: 'てんひなた',
        state: 'missing',
    },
    {
        checked: minutesAgo(40),
        data: {
            current: {
                biography: 'Nachi Pi is a Brazilian DJ.',
                image: picture('deezer-nachipi', 'N'),
                link: null,
                uploaded: false,
            },
            navidrome: { fans: 3410, id: '1', name: 'Nachipi' },
            right: { commons: null, deezer: null, mbid: null, name: 'nachipi' },
            suggested: { biography: null, image: null, image_source: 'deezer' },
        },
        fixed: null,
        id: 'ar-nachipi',
        mbid: null,
        name: 'なちぴ',
        state: 'wrong',
    },
    {
        checked: daysAgo(2),
        data: {
            current: { biography: null, image: null, link: null, uploaded: true },
        },
        fixed: {
            biography: { lang: 'en', text: 'Utsu-P is a Japanese Vocaloid producer.' },
            image: picture('wiki-utsup', '鬱'),
        },
        id: 'ar-utsup',
        mbid: 'b0000002-0000-4000-8000-000000000000',
        name: '鬱P',
        state: 'fixed',
    },
];

// --- uploaders, repair, locks, history ---------------------------------------------------------------------------

const uploaderRules = (): UploaderRule[] => [
    { artist: null, kind: 'uploader', songs: 7, uploader: 'あたたかい水族館' },
    { artist: '鬱P', kind: 'artist', songs: 12, uploader: 'ButteryandBubbly' },
    { artist: null, kind: 'title', songs: 1, uploader: '「永遠」EIENMUSIC' },
];

const uploaderSuggestions = (): UploaderSuggestion[] => [
    { artist: 'Aliey:S', songs: 3, uploader: 'VOCALOID ARCHIVE' },
    { artist: '中村さんそ', songs: 1, uploader: 'sanso fan uploads' },
];

const repairItem = (videoId: string, target: string, track: number, locked = false): RepairItem => {
    const { album, artist, title } = song(videoId);
    return { artist, current: album, locked, target, title, track, video_id: videoId };
};

const repairItems = (): RepairItem[] => [
    repairItem('smp-sweety', '中村さんそに魅せられて', 1),
    repairItem('smp-gravity', '中村さんそに魅せられて', 2, true),
    repairItem('smp-fuwari', '中村さんそに魅せられて', 3),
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
    lock(1, 'song', 'manual', { videoId: 'smp-gravity' }),
    lock(2, 'field', 'edit', { field: 'title', videoId: 'smp-long' }),
    lock(3, 'field', 'rejected', { field: 'genre', videoId: 'smp-flower' }),
    lock(4, 'field', 'outside', { field: 'cover', videoId: 'smp-anti-3' }),
    lock(5, 'album', 'manual', { name: '中村さんそはまだ足りない' }),
    lock(6, 'artist', 'manual', { name: 'ナユタン星人' }),
    lock(7, 'field', 'undo', { field: 'album', videoId: 'smp-sky' }),
    // the locked songs of Duplicates
    lock(8, 'song', 'manual', { videoId: 'smp-anti-3' }),
    lock(9, 'song', 'manual', { videoId: 'smp-sky' }),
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
                historySong('smp-dogma', [
                    change('title', 'DOGMA ', 'DOGMA', 'musicbrainz', 96),
                    change('date', null, '2020', 'musicbrainz', 96),
                    change('genre', 'jpop', 'J-Pop', 'lastfm', 90),
                ]),
                historySong('smp-aishigure', [
                    change('artist', 'aqu3ra feat.初音ミク', 'aqu3ra', 'musicbrainz', 95),
                    change(
                        'artists',
                        ['aqu3ra feat.初音ミク'],
                        ['aqu3ra', '初音ミク'],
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
                historySong('smp-anti-1', [
                    change(
                        'title',
                        'アンチクロロベンゼン＃',
                        'アンチクロロベンゼン#',
                        'deezer',
                        92,
                    ),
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
                historySong('smp-sanso-08', [
                    change('album', 'さよなら', '中村さんそを秘密にしてて', 'musicbrainz', 93),
                    change('track', null, 8, 'musicbrainz', 93),
                    change('album_source', 'title', 'album', 'musicbrainz', 93),
                ]),
                historySong('smp-doro', [
                    change('album', 'どろあまちゅ♡', '中村さんそがわからない', 'musicbrainz', 90),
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
                historySong('smp-chouso', [
                    change('mb_albumid', 'rel-diarrhea-old', 'rel-diarrhea', null, null),
                    change('date', '2019', '2018', null, null),
                    change('releasedate', '2019-07-24', '2018-01-01', null, null),
                    change('albumartist', 'Utsu-P', '鬱P', null, null),
                ]),
                historySong('smp-doll', [
                    change('mb_albumid', 'rel-diarrhea-old', 'rel-diarrhea', null, null),
                    change('date', '2019', '2018', null, null),
                    change('albumartist', 'Utsu-P', '鬱P', null, null),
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
                historySong('smp-flower', [
                    change('artist', 'なちぴ / Nachipi', 'なちぴ', 'musicbrainz', 94, daysAgo(3)),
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
            songs: [historySong('smp-wave', [change('genre', null, 'J-Pop', 'lastfm', 91)])],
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
                { current: '鬱P - Sky Burial (CD-R Version)', finished: null },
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
            ? { current: 'てんひなた', done: 3, running: true, total: 9 }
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
        { country: 'JP', id: MB_SANSO, name: '中村さんそ', type: 'Person' },
        { country: 'JP', id: 'b0000002-0000-4000-8000-000000000000', name: '鬱P', type: 'Person' },
        { country: 'FR', id: 'b0000009-0000-4000-8000-000000000000', name: 'Sanso', type: 'Group' },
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
    artist: '中村さんそ',
    date,
    id,
    primary_type: type,
    secondary_types: secondary,
    title,
    track_count: tracks,
});

export const sampleSearchReleases = (): { items: SearchRelease[] } => ({
    items: [
        searchRelease(HIMITSU, '中村さんそを秘密にしてて', '2021-06-01', 'Album', 8),
        searchRelease('rel-mise', '中村さんそに魅せられて', '2022-03-01', 'Album', 15, [
            'Compilation',
        ]),
        searchRelease('rel-produce', '中村さんそをプロデュースEP', '2019-05-01', 'EP', 3),
        searchRelease('rel-mada', '中村さんそはまだ足りない', '2020-08-01', 'EP', 4),
        searchRelease('rel-yume', '中村さんそと夢の続きで', '2023-01-01', 'Album', 9),
    ],
});

/** 鬱P has too many releases to list; any other artist lists them. */
export const sampleArtistReleases = (artistId: string) =>
    artistId.startsWith('b0000002')
        ? { items: [], too_many: true }
        : { ...sampleSearchReleases(), too_many: false };
