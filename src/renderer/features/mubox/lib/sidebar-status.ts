/**
 * Pure logic of the indicators beside Downloader and Library Health in the sidebar: what each is doing, whether it
 * is stuck, and whether it ended while you were elsewhere. Unit tested without React.
 */

export type SidebarKind =
    | 'attention'
    | 'done'
    | 'failed'
    | 'idle'
    | 'paused'
    | 'stopped'
    | 'stuck'
    | 'waiting'
    | 'working';

/** What the sidebar remembers between two answers of mubox. */
export interface Watch {
    active: boolean;
    /** Time of the last answer, in milliseconds. */
    at: number;
    /** Finished songs (Downloader) or the run's id (Library Health) before the work that goes on now. */
    base: null | number | string;
    /** Requests that failed in a row. */
    misses: number;
    /** Changes whenever a song moves on. */
    progress: string;
    /** How long nothing has moved, in milliseconds. */
    still: number;
    /** It ended and its page was not opened since. */
    unseen: boolean;
}

interface Answer {
    active: boolean;
    at: number;
    /** The page is open. */
    open: boolean;
    /** Paused by hand or by YouTube's slow down: not stuck. */
    paused?: boolean;
    progress: string;
}

export const NEW_WATCH: Watch = {
    active: false,
    at: 0,
    base: null,
    misses: 0,
    progress: '',
    still: 0,
    unseen: false,
};

export const STUCK_MS = 3 * 60_000;
/** One late answer (the computer slept) counts no more than this. */
// more than the idle read of IDLE_MS (use-sidebar-status.ts), which is all there is while only lookups wait
const LONGEST_STEP_MS = 65_000;
const LOST_AFTER = 2;

const move = (watch: Watch, { active, at, paused, progress }: Answer): Watch => {
    const same = active && watch.active && !paused && progress === watch.progress;
    return {
        ...watch,
        active,
        at,
        // the same answer looked at again, as when the page opens, does not end a silence
        misses: at === watch.at ? watch.misses : 0,
        progress,
        still: same ? watch.still + Math.min(Math.max(0, at - watch.at), LONGEST_STEP_MS) : 0,
    };
};

/** `finished`: every song mubox has finished so far, so what Clear finished hides still counts. */
export const watchDownloads = (watch: Watch, answer: Answer & { finished: number }): Watch => {
    const next = move(watch, answer);
    if (answer.active) {
        return { ...next, base: watch.active ? watch.base : answer.finished, unseen: false };
    }
    const ended = watch.active && answer.finished > Number(watch.base ?? 0);
    return { ...next, unseen: !answer.open && (ended || watch.unseen) };
};

/** The first answer is where it starts from: a run that ended before it is old news. A run with nothing to check
 * ends unannounced, unless it failed. */
export const watchRun = (
    watch: Watch,
    answer: Answer & { run: null | { id: string; state: string; total: number } },
): Watch => {
    const next = { ...move(watch, answer), base: answer.run?.id ?? null };
    if (answer.active || !answer.run) return { ...next, unseen: false };
    const ended = watch.active || (watch.at > 0 && watch.base !== answer.run.id);
    const worthIt = answer.run.total > 0 || answer.run.state === 'failed';
    return { ...next, unseen: !answer.open && ((ended && worthIt) || watch.unseen) };
};

export const watchMiss = (watch: Watch): Watch => ({ ...watch, misses: watch.misses + 1 });

export const watchSeen = (watch: Watch): Watch =>
    watch.unseen ? { ...watch, unseen: false } : watch;

/** Lost is only said of something that answered before. */
export const isLost = (watch: Watch) => watch.at > 0 && watch.misses >= LOST_AFTER;

export const downloaderKind = (
    watch: Watch,
    attention: number,
    paused: boolean,
    held = false,
): SidebarKind => {
    if (isLost(watch)) return 'stuck';
    if (held) return 'paused';
    if (paused) return 'waiting';
    if (watch.active) return watch.still >= STUCK_MS ? 'stuck' : 'working';
    if (attention > 0) return 'attention';
    return watch.unseen ? 'done' : 'idle';
};

export const healthKind = (watch: Watch, state: string | undefined): SidebarKind => {
    if (watch.active) return isLost(watch) || watch.still >= STUCK_MS ? 'stuck' : 'working';
    if (!watch.unseen) return 'idle';
    return state === 'failed' || state === 'stopped' ? state : 'done';
};
