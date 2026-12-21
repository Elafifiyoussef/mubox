/**
 * The Downloader's activity as one list of items: downloads and Spotify songs being found on YouTube Music
 * (ADR-0014) side by side, each with where it stands, so the cards and the rows can be filtered and sorted alike.
 * No imports on purpose: it is unit tested with Node's built-in runner (see activity-items.test.ts).
 */

export interface ActivityItem<J, F> {
    artist: null | string;
    created: number;
    duration: null | number;
    /** a Spotify song being found (absent for a download) */
    find?: F;
    /** a song a search found, not downloaded yet: which result and song it is, and whether it is picked */
    found?: FoundRef;
    /** a download (absent for a Spotify song still being found) */
    job?: J;
    key: string;
    /** its place in the album or playlist it came from, when it came from one */
    position: null | number;
    /** the album or playlist it came from, when it came from one */
    source: null | string;
    status: ItemStatus;
    title: string;
    updated: number;
    /** the YouTube video, once there is one */
    videoId: null | string;
}

/**
 * Why a song failed, in two or three plain words for the card's Failed chip (its hover): never the raw message,
 * which can be a long yt-dlp line or an HTTP code.
 */
export type FailReason =
    | 'ageLimit'
    | 'busy'
    | 'copyright'
    | 'diskFull'
    | 'membersOnly'
    | 'network'
    | 'notFound'
    | 'private'
    | 'region'
    | 'server'
    | 'unavailable'
    | 'unknown';

/** Where a found song is in the search results: its result, and its song in that result (none for a video). */
export interface FoundRef {
    entry: null | number;
    item: number;
    /** the result is a playlist that goes on past the songs read (Load more) */
    more: boolean;
    /** already in the library: nothing to pick */
    owned: boolean;
    picked: boolean;
    /** a video link that also names a playlist: that playlist's link (Whole playlist instead) */
    wholeUrl: null | string;
}

/**
 * Where an item stands: found by a search, on its way, failed, waiting for the user's pick, downloaded, or not
 * downloaded because it is already in the library (`owned`).
 */
export type ItemStatus = 'check' | 'done' | 'failed' | 'found' | 'owned' | 'progress';

/** Finished: downloaded, or already in the library. */
export const isFinished = (status: ItemStatus) => status === 'done' || status === 'owned';

export type SortKey = 'artist' | 'name' | 'newest' | 'oldest' | 'source' | 'status';

interface CheckedLike {
    entries?: (EntryLike & { selected: boolean })[];
    kind: string;
    more?: boolean;
    playlist_url?: string;
    selected: boolean;
    status: string;
    title?: string;
    uploader?: null | string;
    video_id: null | string;
}

interface EntryLike {
    artists?: string[];
    duration?: null | number;
    id: null | string;
    in_library?: boolean;
    position: number;
    skip?: null | string;
    spotify_id?: null | string;
    title: string;
    uploader?: null | string;
}

interface FindLike {
    artists: null | string;
    created: number;
    duration: null | number;
    id: number;
    /** the download, once found */
    job_id?: null | number;
    position?: null | number;
    source_title: null | string;
    state: string;
    title: string;
    updated: number;
    video_id: null | string;
}

interface JobLike {
    created: number;
    error?: null | string;
    id: number;
    playlist_title: null | string;
    position?: null | number;
    state: string;
    title: null | string;
    updated: number;
    uploader?: null | string;
    video_id: string;
    video_title?: null | string;
}

// a skipped download is a song already in the library (or added to another album as a copy): finished, as a
// download. One already in the library shows in Activity with its batch ("Already downloaded"), but not in
// Recently downloaded, since nothing was downloaded for it; a copy is a new file, so it is listed there
const JOB_STATUS: Record<string, ItemStatus | undefined> = {
    canceled: 'failed',
    done: 'done',
    failed: 'failed',
    queued: 'progress',
    running: 'progress',
    skipped: 'done',
};

const FIND_STATUS: Record<string, ItemStatus | undefined> = {
    canceled: 'failed',
    failed: 'failed',
    needs_check: 'check',
    not_found: 'failed',
    queued: 'progress',
    running: 'progress',
};

// what needs the user first (a pick, then a failure), then what is moving, then what is settled
const STATUS_ORDER: Record<ItemStatus, number> = {
    check: 0,
    done: 5,
    failed: 1,
    found: 3,
    owned: 4,
    progress: 2,
};

// found songs sort as the newest of all, in the order the search listed them
const FOUND_TIME = 4_000_000_000;

const NETWORK = [
    'getaddrinfo failed',
    'failed to resolve',
    'name or service not known',
    'temporary failure in name resolution',
    'connection reset',
    'connection refused',
    'connection aborted',
    'timed out',
    'network is unreachable',
    'max retries exceeded',
];

export const MAX_ERROR = 200;

// what a failure's message says, in lower case, and the plain reason it stands for; the first that matches wins
// (a private or removed video says "video unavailable" too, so those come first)
const FAIL_MARKERS: [FailReason, string[]][] = [
    ['private', ['private video']],
    ['membersOnly', ['members-only', 'members only', 'join this channel']],
    [
        'ageLimit',
        ['confirm your age', 'age-restricted', 'age restricted', 'inappropriate for some users'],
    ],
    [
        'region',
        ['available in your country', 'blocked it in your country', 'geo restrict', 'geo-restrict'],
    ],
    ['copyright', ['copyright']],
    ['busy', ['429', 'too many requests', 'not a bot', 'rate limit', 'rate-limit']],
    ['network', NETWORK],
    ['diskFull', ['no space left', 'disk full', 'not enough space']],
    [
        'unavailable',
        [
            'video unavailable',
            'not available',
            'no longer available',
            'has been removed',
            'been terminated',
            'does not exist',
        ],
    ],
    ['notFound', ['nothing on youtube', 'not found', 'no results', '404']],
    [
        'server',
        [
            'http error 5',
            'internal server error',
            'bad gateway',
            'service unavailable',
            '500',
            '502',
            '503',
        ],
    ],
];

/** `from`: the Spotify song the download was found for, which knows its artists and length from the start. */
const fromJob = <J extends JobLike, F>(job: J, from?: FindLike): ActivityItem<J, F> | null => {
    const status = alreadyOwned(job) ? 'owned' : JOB_STATUS[job.state];
    if (!status) return null;
    return {
        artist: from?.artists || job.uploader || null,
        created: job.created,
        duration: from?.duration ?? null,
        job,
        key: `job-${job.id}`,
        position: job.position ?? from?.position ?? null,
        source: job.playlist_title,
        status,
        title: job.video_title || job.title || job.video_id,
        updated: job.updated,
        videoId: job.video_id,
    };
};

const fromFind = <J, F extends FindLike>(find: F): ActivityItem<J, F> | null => {
    const status = FIND_STATUS[find.state];
    if (!status) return null;
    return {
        artist: find.artists,
        created: find.created,
        duration: find.duration,
        find,
        key: `find-${find.id}`,
        position: find.position ?? null,
        source: find.source_title,
        status,
        title: find.title,
        updated: find.updated,
        videoId: find.video_id,
    };
};

const text = (value: null | string) => (value ?? '').toLocaleLowerCase();

/** A song of a found list that a download can take (not private or deleted, not already owned). */
const usable = (entry: EntryLike) =>
    Boolean(entry.id || entry.spotify_id) && !entry.skip && !entry.in_library;

/** The picked songs of a found list: the ones picked one by one, or every usable one when none is. */
const pickedOf = (item: CheckedLike) => {
    const entries = (item.entries ?? []).filter(usable);
    if (!item.selected) return new Set<EntryLike>();
    const chosen = entries.filter((entry) => entry.selected);
    return new Set<EntryLike>(chosen.length ? chosen : entries);
};

/**
 * Everything still open (on its way, failed or waiting for a pick), plus the songs of the current batch that
 * finished: downloaded from `batch.start` on (when the batch began, queue.ts batchStart) and after
 * `batch.cleared` (Clear finished). Every downloaded song is in recentItems as well.
 */
export function activityItems<J extends JobLike, F extends FindLike>(
    jobs: J[],
    finds: F[],
    batch: { cleared: number; start: number } = { cleared: 0, start: Infinity },
): ActivityItem<J, F>[] {
    const found = new Map(finds.map((find) => [find.job_id, find]));
    return [
        ...jobs.map((job) => fromJob<J, F>(job, found.get(job.id))),
        ...finds.map((find) => fromFind<J, F>(find)),
    ].filter(
        (item): item is ActivityItem<J, F> =>
            item !== null &&
            (!isFinished(item.status) ||
                (item.created >= batch.start && item.updated > batch.cleared)),
    );
}

/** The plain reason for a failure: from its message, or from the state when there is none (not found). */
export function failReason(error: null | string | undefined, state?: string): FailReason {
    const low = (error ?? '').toLowerCase();
    if (low) {
        const hit = FAIL_MARKERS.find(([, markers]) =>
            markers.some((marker) => low.includes(marker)),
        );
        if (hit) return hit[0];
    }
    return state === 'not_found' ? 'notFound' : 'unknown';
}

/**
 * The items that pass the filter: one of `statuses` (none chosen: every status) and from one of `sources` (none
 * chosen: from anywhere; an item from no album or playlist counts as the empty name).
 */
export function filterItems<T extends { source: null | string; status: ItemStatus }>(
    items: T[],
    statuses: ItemStatus[] = [],
    sources: string[] = [],
): T[] {
    return items.filter(
        (item) =>
            (statuses.length === 0 || statuses.includes(item.status)) &&
            (sources.length === 0 || sources.includes(item.source ?? '')),
    );
}

/**
 * The songs a search found, one item each, picked as they will download: a video is its own song, a playlist,
 * album or Spotify link gives its songs (not the private or deleted ones). A song already in the library shows,
 * with nothing to pick.
 */
export function foundItems<J, F, C extends CheckedLike>(checked: C[]): ActivityItem<J, F>[] {
    const out: ActivityItem<J, F>[] = [];
    checked.forEach((item, index) => {
        if (item.status !== 'ok') return;
        const time = FOUND_TIME - index * 10_000;
        if (item.kind === 'video') {
            out.push({
                artist: item.uploader ?? null,
                created: time,
                duration: null,
                found: {
                    entry: null,
                    item: index,
                    more: false,
                    owned: false,
                    picked: item.selected,
                    wholeUrl: item.playlist_url ?? null,
                },
                key: `found-${index}`,
                position: null,
                source: null,
                status: 'found',
                title: item.title || item.video_id || '',
                updated: time,
                videoId: item.video_id,
            });
            return;
        }
        const picked = pickedOf(item);
        (item.entries ?? []).forEach((entry, at) => {
            if (entry.skip || !(entry.id || entry.spotify_id)) return;
            out.push({
                artist: entry.artists?.join(', ') || entry.uploader || null,
                created: time - at,
                duration: entry.duration ?? null,
                found: {
                    entry: at,
                    item: index,
                    more: Boolean(item.more),
                    owned: Boolean(entry.in_library),
                    picked: picked.has(entry),
                    wholeUrl: null,
                },
                key: `found-${index}-${entry.position}`,
                position: entry.position,
                source: item.title ?? null,
                // one already in the library is filtered with the songs already downloaded, not with Found
                status: entry.in_library ? 'owned' : 'found',
                title: entry.title,
                updated: time - at,
                videoId: entry.id,
            });
        });
    });
    return out;
}

/** The albums and playlists the items came from, by name, for the filter (the empty name last). */
export function itemSources(items: { source: null | string }[]): string[] {
    const names = [...new Set(items.map((item) => item.source ?? ''))];
    return names.sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)));
}

/**
 * The new items, with each one that did not change since `previous` (the same fields, the same job or find)
 * replaced by its earlier object, so a card or row drawn from it is not drawn again.
 */
export function keepSame<T extends { key: string }>(previous: Map<string, T>, next: T[]): T[] {
    return next.map((item) => {
        const old = previous.get(item.key);
        return old && sameItem(old, item) ? old : item;
    });
}

const sameItem = (a: object, b: object) => {
    const x = a as Record<string, unknown>;
    const y = b as Record<string, unknown>;
    const keys = Object.keys(x);
    if (keys.length !== Object.keys(y).length) return false;
    return keys.every((key) =>
        // a found song's place in the results is a small object made anew each time
        key === 'found' && x[key] && y[key]
            ? sameItem(x[key] as object, y[key] as object)
            : x[key] === y[key],
    );
};

/** Every found song picked (on) or none (off). */
export function pickAllFound<C extends CheckedLike>(checked: C[], on: boolean): C[] {
    return checked.map((item) => ({
        ...item,
        entries: item.entries?.map((entry) => ({ ...entry, selected: false })),
        selected: on,
    }));
}

/**
 * The results with one found song picked or not. A list keeps its own form: none picked one by one means the whole
 * list, so picking every song goes back to that, and unpicking the last one unpicks the result.
 */
export function pickFound<C extends CheckedLike>(checked: C[], ref: FoundRef, on: boolean): C[] {
    return checked.map((item, index) => {
        if (index !== ref.item) return item;
        if (ref.entry === null) return { ...item, selected: on };
        const entries = item.entries ?? [];
        const target = entries[ref.entry];
        const next = pickedOf(item);
        if (on) next.add(target);
        else next.delete(target);
        const all = entries.filter(usable);
        if (next.size === 0) {
            return {
                ...item,
                entries: entries.map((e) => ({ ...e, selected: false })),
                selected: false,
            };
        }
        const whole = all.every((entry) => next.has(entry));
        return {
            ...item,
            entries: entries.map((e) => ({ ...e, selected: !whole && next.has(e) })),
            selected: true,
        };
    });
}

/** A download that did not happen: the song is already in the library (and no copy was added). */
export const alreadyOwned = (job: { error?: null | string; state: string }) =>
    job.state === 'skipped' && !(job.error ?? '').includes('as a copy');

/** The downloaded songs (and copies), finished after the Clear all mark; not the ones already in the library. */
export function recentItems<J extends JobLike>(jobs: J[], mark = 0): ActivityItem<J, never>[] {
    return jobs
        .filter((job) => !alreadyOwned(job))
        .map((job) => fromJob<J, never>(job))
        .filter(
            (item): item is ActivityItem<J, never> =>
                item !== null && item.status === 'done' && (mark <= 0 || item.updated > mark),
        );
}

/** The results without one found song (or, with `whole`, without the result it came from). */
export function removeFound<C extends CheckedLike>(
    checked: C[],
    ref: FoundRef,
    whole = false,
): C[] {
    if (whole || ref.entry === null) return checked.filter((_, index) => index !== ref.item);
    return checked.flatMap((item, index) => {
        if (index !== ref.item) return [item];
        const entries = (item.entries ?? []).filter((_, at) => at !== ref.entry);
        return entries.some((entry) => !entry.skip) ? [{ ...item, entries }] : [];
    });
}

/**
 * A short, plain error for a card or a row. A failed connection says so (`network`); any other error keeps its
 * first line, cut at MAX_ERROR characters. mubox stores new errors this way already; older ones are long.
 */
export function shortError(error: null | string | undefined, network: string): string {
    const full = (error ?? '').trim();
    if (!full) return '';
    const low = full.toLowerCase();
    if (NETWORK.some((marker) => low.includes(marker))) return network;
    const first = full.split('\n')[0].replace(/^ERROR:\s*/, '');
    return first.length <= MAX_ERROR ? first : `${first.slice(0, MAX_ERROR - 1).trimEnd()}…`;
}

/**
 * Sorted by `key`; every order ends on newest first. Newest and oldest go by when a song was added, which does not
 * change, so a song does not move when it starts or ends. By status (Activity's default): what needs the user
 * first (a pick, a failure), then in progress, found, already downloaded and downloaded; in each group the songs
 * of one album or playlist stay together, in its order.
 */
export function sortItems<
    T extends {
        artist: null | string;
        created: number;
        position?: null | number;
        source: null | string;
        status: ItemStatus;
        title: string;
        updated: number;
    },
>(items: T[], key: SortKey): T[] {
    const newest = (a: T, b: T) => b.created - a.created || b.updated - a.updated;
    const by: Record<SortKey, (a: T, b: T) => number> = {
        artist: (a, b) => text(a.artist).localeCompare(text(b.artist)),
        name: (a, b) => text(a.title).localeCompare(text(b.title)),
        newest: () => 0,
        oldest: (a, b) => a.created - b.created || a.updated - b.updated,
        source: (a, b) => text(a.source).localeCompare(text(b.source)),
        status: (a, b) =>
            STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
            text(a.source).localeCompare(text(b.source)) ||
            (a.position ?? Infinity) - (b.position ?? Infinity),
    };
    return [...items].sort((a, b) => by[key](a, b) || newest(a, b));
}

/**
 * A filter's choices after one is ticked or unticked. None chosen means every one (all ticked), so unticking one
 * then leaves the others; ticking the last one left goes back to none chosen; the last ticked one can't be
 * unticked, so the list is never empty by mistake.
 */
export function toggleChoice<T>(chosen: T[], value: T): T[] {
    return chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value];
}
