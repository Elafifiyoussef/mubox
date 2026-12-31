/** No imports: unit tested with Node's built-in test runner. */

type Counts = Partial<Record<JobState, number>>;

interface JobLike {
    error?: null | string;
    id: number;
    source?: null | string;
    state: JobState;
    updated: number;
}

type JobState = 'canceled' | 'done' | 'failed' | 'queued' | 'running' | 'skipped';

/** Files added from this PC are listed as finished, but they are no downloads: no batch, no speed. */
export const isDownload = (job: { source?: null | string }) => job.source !== 'file';

export const countOf = (counts: Counts, ...states: JobState[]) =>
    states.reduce((n, state) => n + (counts[state] ?? 0), 0);

export interface BatchCounts {
    /** Part of `failed`: canceled by hand, so nothing waits for you. */
    canceled: number;
    done: number;
    failed: number;
    toCheck: number;
    waiting: number;
}

export type Eta =
    | { hours: number; minutes: number; unit: 'hours' }
    | { minutes: number; unit: 'minutes' }
    | { unit: 'under-a-minute' };

export interface FindSelectionItem {
    artists: string[];
    duration?: number;
    position: number;
    source_title?: string;
    source_type?: string;
    source_url?: string;
    spotify_id?: string;
    title: string;
}

export interface SelectableItem<E extends EntryLike> extends CheckedLike<E> {
    album?: boolean;
    selected: boolean;
}

export interface SelectionItem {
    playlist_id?: string;
    playlist_title?: string;
    position?: number;
    title?: string;
    video_id: string;
}

interface CheckedLike<E extends EntryLike> {
    canonical?: null | string;
    entries?: E[];
    /** A video link: the song is already in the library. */
    in_library?: boolean;
    kind: 'invalid' | 'playlist' | 'spotify' | 'video';
    playlist_id: null | string;
    spotify_type?: null | string;
    status: string;
    title?: string;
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
}

export function buildFinds<E extends EntryLike & { selected: boolean }>(
    items: (SelectableItem<E> & { entries?: E[] })[],
): FindSelectionItem[] {
    const out: FindSelectionItem[] = [];

    for (const item of items) {
        if (item.status !== 'ok' || !item.selected || item.kind !== 'spotify') continue;

        for (const entry of entriesToDownload(item.entries ?? [])) {
            out.push({
                artists: entry.artists ?? [],
                duration: entry.duration ?? undefined,
                position: entry.position,
                source_title: item.title,
                source_type: item.spotify_type ?? undefined,
                source_url: item.canonical ?? undefined,
                spotify_id: entry.spotify_id ?? undefined,
                title: entry.title,
            });
        }
    }

    return out;
}

export function buildSelection<E extends EntryLike & { selected: boolean }>(
    items: (SelectableItem<E> & { entries?: E[] })[],
): SelectionItem[] {
    const out: SelectionItem[] = [];

    for (const item of items) {
        if (item.status !== 'ok' || !item.selected || item.kind === 'spotify') continue;

        if (item.kind === 'video') {
            if (item.video_id && !item.in_library) {
                out.push({ title: item.title, video_id: item.video_id });
            }
            continue;
        }

        const entries = item.entries ?? [];
        const chosen = new Set(entriesToDownload(entries));
        for (const entry of entries) {
            // An album link also sends the songs already in the library: mubox gives them the album's track number (or
            // a copy) instead of downloading them again.
            const owned = Boolean(item.album && entry.in_library && !entry.skip);
            if (!entry.id || !(chosen.has(entry) || owned)) continue;
            out.push({
                playlist_id: item.playlist_id ?? undefined,
                playlist_title: item.title,
                position: entry.position,
                title: entry.title,
                video_id: entry.id,
            });
        }
    }

    return out;
}

/** A Spotify song has no YouTube id yet; its Spotify id stands in. */
export function entriesToDownload<E extends EntryLike & { selected: boolean }>(entries: E[]): E[] {
    const usable = entries.filter(
        (entry) => (entry.id || entry.spotify_id) && !entry.skip && !entry.in_library,
    );
    const picked = usable.filter((entry) => entry.selected);
    return picked.length ? picked : usable;
}

export function estimateEta(tracks: number, secondsPerTrack: null | number): Eta | null {
    if (!secondsPerTrack || !tracks) return null;

    const seconds = tracks * secondsPerTrack;
    if (seconds < 60) return { unit: 'under-a-minute' };

    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return { minutes, unit: 'minutes' };

    return { hours: Math.floor(minutes / 60), minutes: minutes % 60, unit: 'hours' };
}

/** The median gap between the newest completions; a long gap is idle time between batches, not speed. */
export function estimateSecondsPerTrack(jobs: JobLike[]): null | number {
    const done = jobs
        .filter((job) => job.state === 'done' && isDownload(job))
        .map((job) => job.updated)
        .sort((a, b) => b - a)
        .slice(0, 40);

    const gaps: number[] = [];
    for (let i = 0; i + 1 < done.length; i++) {
        const gap = done[i] - done[i + 1];
        if (gap >= 0 && gap < 120) gaps.push(gap);
    }

    if (gaps.length < 3) return null;

    gaps.sort((a, b) => a - b);
    return Math.max(1, gaps[Math.floor(gaps.length / 2)]);
}

/** mubox queues the download before it marks a song found, so a downloads list read after that already has it. */
export function lookupsMovedOn(
    before: Partial<Record<string, number>> | undefined,
    now: Partial<Record<string, number>>,
): boolean {
    const found = (counts: typeof before) => counts?.found ?? 0;
    const waiting = (counts: typeof before) => (counts?.queued ?? 0) + (counts?.running ?? 0);
    return found(now) !== found(before) || waiting(now) < waiting(before);
}

/** Taken from the jobs, not the clock, so it is in the same units as `updated`. */
export function recentClearMark(jobs: JobLike[]): number {
    return jobs
        .filter((job) => job.state === 'done' || job.state === 'skipped')
        .reduce((mark, job) => Math.max(mark, job.updated), 0);
}

const FIND_WAITING = ['queued', 'running'];
const FIND_FAILED = ['canceled', 'failed', 'not_found'];

/** Open songs, plus what finished since batchStart and after `cleared` (Clear finished). */
export function batchCounts(
    jobs: { created: number; source?: null | string; state: JobState; updated?: number }[],
    finds: { created: number; state: string }[],
    since = 0,
    cleared = 0,
): BatchCounts {
    const openJobs = jobs.filter((job) => !['done', 'skipped'].includes(job.state));
    const openFinds = finds.filter((find) => find.state !== 'found');
    const start = batchStart(jobs, finds, since);
    return {
        canceled: countStates(openJobs, ['canceled']) + countStates(openFinds, ['canceled']),
        done: Number.isFinite(start)
            ? jobs.filter(
                  (job) =>
                      ['done', 'skipped'].includes(job.state) &&
                      isDownload(job) &&
                      job.created >= start &&
                      (job.updated ?? job.created) > cleared,
              ).length
            : 0,
        failed: countStates(openJobs, ['canceled', 'failed']) + countStates(openFinds, FIND_FAILED),
        toCheck: countStates(openFinds, ['needs_check']),
        waiting:
            countStates(openJobs, ['queued', 'running']) + countStates(openFinds, FIND_WAITING),
    };
}

/** Download (`since`), or the oldest open song when that is earlier. Infinity when there is no batch. */
export function batchStart(
    jobs: { created: number; state: JobState }[],
    finds: { created: number; state: string }[],
    since = 0,
): number {
    const oldestOpen = Math.min(
        ...jobs.filter((job) => !['done', 'skipped'].includes(job.state)).map((job) => job.created),
        ...finds.filter((find) => find.state !== 'found').map((find) => find.created),
    );
    return since > 0 ? Math.min(since, oldestOpen) : oldestOpen;
}

const countStates = (items: { state: string }[], states: string[]) =>
    items.filter((item) => states.includes(item.state)).length;
