/** No imports: unit tested with Node's built-in test runner. */

export interface ActivityItem<J, F> {
    artist: null | string;
    created: number;
    duration: null | number;
    find?: F;
    found?: FoundRef;
    job?: J;
    key: string;
    position: null | number;
    source: null | string;
    status: ItemStatus;
    title: string;
    updated: number;
    videoId: null | string;
}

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

export interface FoundRef {
    entry: null | number;
    item: number;
    /** A playlist with more songs than were read (Load more). */
    more: boolean;
    owned: boolean;
    picked: boolean;
    similar: null | SimilarSong;
    /** The playlist a video link also names (Whole playlist). */
    wholeUrl: null | string;
}

export type ItemStatus = 'check' | 'done' | 'failed' | 'found' | 'owned' | 'progress';

/** Why a whole link couldn't be read: the list or song isn't there, or can't be seen. */
export type LinkReason = 'albumGone' | 'playlistGone' | 'songGone';

export const isFinished = (status: ItemStatus) => status === 'done' || status === 'owned';

/** A library song that seems to be the same one, from another upload. */
export interface SimilarSong {
    artist: null | string;
    title: null | string;
    video_id: string;
}

export type SortKey = 'artist' | 'name' | 'newest' | 'oldest' | 'source' | 'status';

interface CheckedLike {
    /** An album link. */
    album?: boolean;
    duration?: null | number;
    entries?: (EntryLike & { selected: boolean })[];
    /** A video link: the song is already in the library. */
    in_library?: boolean;
    kind: string;
    more?: boolean;
    playlist_url?: string;
    selected: boolean;
    similar?: null | SimilarSong;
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
    similar?: null | SimilarSong;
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
    /** 'file': added from this PC, so no part of a batch of downloads */
    source?: null | string;
    state: string;
    title: null | string;
    updated: number;
    uploader?: null | string;
    video_id: string;
    video_title?: null | string;
}

// Skipped means already in the library, or added to another album as a copy.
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

const STATUS_ORDER: Record<ItemStatus, number> = {
    check: 0,
    done: 5,
    failed: 1,
    found: 3,
    owned: 4,
    progress: 2,
};

// Found songs sort as the newest, in the order the search listed them.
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

const SPOTIFY_GONE = /no public item|no song list|no songs at this link/i;

// First match wins. Private and removed videos also say "video unavailable", so they come first.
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

/** `from`: the Spotify song this download was found for, which knows its artists and length. */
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

const usable = (entry: EntryLike) =>
    Boolean(entry.id || entry.spotify_id) && !entry.skip && !entry.in_library;

/** None picked one by one means every usable song. */
const pickedOf = (item: CheckedLike) => {
    const entries = (item.entries ?? []).filter(usable);
    if (!item.selected) return new Set<EntryLike>();
    const chosen = entries.filter((entry) => entry.selected);
    return new Set<EntryLike>(chosen.length ? chosen : entries);
};

/**
 * How a read link starts: a song the library seems to have from another upload is not picked. An album keeps all its
 * songs, or it would miss one.
 */
export function startPicks<C extends CheckedLike>(item: C): C {
    if (item.kind === 'video') return item.similar ? { ...item, selected: false } : item;
    const all = (item.entries ?? []).filter(usable);
    if (item.album || !all.some((entry) => entry.similar)) return item;
    const fresh = new Set(all.filter((entry) => !entry.similar));
    return {
        ...item,
        entries: item.entries?.map((entry) => ({ ...entry, selected: fresh.has(entry) })),
        selected: item.selected && fresh.size > 0,
    };
}

const pickedAt = (item: CheckedLike) => {
    const picked = pickedOf(item);
    return (item.entries ?? []).map((entry) => picked.has(entry)).join();
};

/** Open items, plus the current batch's finished ones: started from `batch.start`, finished after `batch.cleared`. */
export function activityItems<J extends JobLike, F extends FindLike>(
    jobs: J[],
    finds: F[],
    batch: { cleared: number; start: number } = { cleared: 0, start: Infinity },
): ActivityItem<J, F>[] {
    const found = new Map(finds.map((find) => [find.job_id, find]));
    return [
        ...jobs
            .filter((job) => job.source !== 'file')
            .map((job) => fromJob<J, F>(job, found.get(job.id))),
        ...finds.map((find) => fromFind<J, F>(find)),
    ].filter(
        (item): item is ActivityItem<J, F> =>
            item !== null &&
            (!isFinished(item.status) ||
                (item.created >= batch.start && item.updated > batch.cleared)),
    );
}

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

export function foundItems<J, F, C extends CheckedLike>(checked: C[]): ActivityItem<J, F>[] {
    const out: ActivityItem<J, F>[] = [];
    checked.forEach((item, index) => {
        if (item.status !== 'ok') return;
        const time = FOUND_TIME - index * 10_000;
        if (item.kind === 'video') {
            out.push({
                artist: item.uploader ?? null,
                created: time,
                duration: item.duration ?? null,
                found: {
                    entry: null,
                    item: index,
                    more: false,
                    owned: Boolean(item.in_library),
                    picked: item.selected && !item.in_library,
                    similar: item.similar ?? null,
                    wholeUrl: item.playlist_url ?? null,
                },
                key: `found-${index}`,
                position: null,
                source: null,
                status: item.in_library ? 'owned' : 'found',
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
                    similar: entry.similar ?? null,
                    wholeUrl: null,
                },
                key: `found-${index}-${entry.position}`,
                position: entry.position,
                source: item.title ?? null,
                status: entry.in_library ? 'owned' : 'found',
                title: entry.title,
                updated: time - at,
                videoId: entry.id,
            });
        });
    });
    return out;
}

export function itemSources(items: { source: null | string }[]): string[] {
    const names = [...new Set(items.map((item) => item.source ?? ''))];
    return names.sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)));
}

export function keepSame<T extends { key: string }>(previous: Map<string, T>, next: T[]): T[] {
    return next.map((item) => {
        const old = previous.get(item.key);
        return old && sameItem(old, item) ? old : item;
    });
}

/** More songs were read (Load more): they start like the first ones, unless you changed the picks by then. */
export function startPicksAfterMore<C extends CheckedLike>(before: C, after: C): C {
    const anew = (item: C) =>
        startPicks({
            ...item,
            entries: item.entries?.map((entry) => ({ ...entry, selected: false })),
            selected: true,
        });
    return pickedAt(before) === pickedAt(anew(before)) ? anew(after) : after;
}

const sameItem = (a: object, b: object) => {
    const x = a as Record<string, unknown>;
    const y = b as Record<string, unknown>;
    const keys = Object.keys(x);
    if (keys.length !== Object.keys(y).length) return false;
    return keys.every((key) =>
        // A found ref is a new object on every read.
        key === 'found' && x[key] && y[key]
            ? sameItem(x[key] as object, y[key] as object)
            : x[key] === y[key],
    );
};

/**
 * The plain reason for a link that couldn't be read, or null when mubox's own message already says it plainly.
 * `kind` is what the user calls the link (links.ts linkKind).
 */
export function linkError(
    error: null | string | undefined,
    kind?: string,
): FailReason | LinkReason | null {
    const reason = failReason(error);
    if (reason === 'busy' || reason === 'diskFull' || reason === 'network' || reason === 'server') {
        return reason;
    }
    const tool = !error || /^\s*(ERROR:|\[[\w:]+\])/i.test(error);
    const gone = reason !== 'unknown' || tool || SPOTIFY_GONE.test(error ?? '');
    if (gone && kind === 'album') return 'albumGone';
    if (gone && (kind === 'playlist' || kind === 'mix')) return 'playlistGone';
    if (gone && kind === 'song' && SPOTIFY_GONE.test(error ?? '')) return 'songGone';
    if (reason !== 'unknown') return reason;
    return tool ? 'unknown' : null;
}

export function pickAllFound<C extends CheckedLike>(checked: C[], on: boolean): C[] {
    return checked.map((item) => ({
        ...item,
        entries: item.entries?.map((entry) => ({ ...entry, selected: false })),
        selected: on,
    }));
}

/** None picked one by one means the whole list, so picking every song goes back to that. */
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

/** Skipped with nothing to show: not added to another album as a copy, nor moved to one that ranks higher (ADR-0013). */
export const alreadyOwned = (job: { error?: null | string; state: string }) =>
    job.state === 'skipped' &&
    !(job.error ?? '').includes('as a copy') &&
    !(job.error ?? '').includes('· moved to');

export function recentItems<J extends JobLike>(jobs: J[], mark = 0): ActivityItem<J, never>[] {
    return jobs
        .filter((job) => !alreadyOwned(job))
        .map((job) => fromJob<J, never>(job))
        .filter(
            (item): item is ActivityItem<J, never> =>
                item !== null && item.status === 'done' && (mark <= 0 || item.updated > mark),
        );
}

export function removeFound<C extends CheckedLike>(
    checked: C[],
    ref: FoundRef,
    whole = false,
): C[] {
    if (whole || ref.entry === null) return checked.filter((_, index) => index !== ref.item);
    return checked.flatMap((item, index) => {
        if (index !== ref.item) return [item];
        const entries = (item.entries ?? []).filter((_, at) => at !== ref.entry);
        if (!entries.some((entry) => !entry.skip)) return [];
        // the last song picked one by one is gone: none picked would mean the whole list
        const oneByOne = (list: typeof entries) => list.some((e) => e.selected && usable(e));
        const emptied = oneByOne(item.entries ?? []) && !oneByOne(entries);
        return [{ ...item, entries, selected: item.selected && !emptied }];
    });
}

/** The raw message, for a row's details only: its first line, without yt-dlp's "ERROR:". */
export function shortError(error: null | string | undefined): string {
    const full = (error ?? '').trim();
    if (!full) return '';
    const first = full.split('\n')[0].replace(/^ERROR:\s*/, '');
    return first.length <= MAX_ERROR ? first : `${first.slice(0, MAX_ERROR - 1).trimEnd()}…`;
}

/**
 * Every order ends on newest first. Newest and oldest use the time a song was added, so songs don't move when they
 * start or finish.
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

export function toggleChoice<T>(chosen: T[], value: T): T[] {
    return chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value];
}
