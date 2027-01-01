/**
 * Listening data: one record per play, with what happened and no opinion about it (docs/mubox/PLAN-listening-data.md).
 * What counts as a skip is worked out when the data is read, so that rule can change without losing anything.
 * No imports on purpose: it is unit tested with Node's built-in runner (see listening.test.ts).
 */

export type EndReason =
    | 'app_closed'
    | 'error'
    | 'finished'
    | 'next'
    | 'paused_long'
    | 'picked_other'
    | 'previous'
    | 'queue_cleared'
    | 'restart'
    | 'stopped';

/** One entry of the play queue. The same song queued twice is two entries. */
export interface ListenedEntry {
    /** Seconds, or 0 when the length isn't known. */
    durationSec: number;
    id: string;
    uid: string;
}

export interface ListenedPlay {
    continues: null | string;
    duration: null | number;
    end_pos: number;
    end_reason: EndReason;
    ended_at: number;
    id: string;
    /** Seconds that really sounded: repeated parts count again, jumped parts don't. */
    listened: number;
    paused: number;
    pauses: number;
    ranges: [number, number][];
    song_id: string;
    start_pos: number;
    start_reason: StartReason;
    started_at: number;
}

export interface ListeningTrackerDeps<Entry extends ListenedEntry> {
    /** The player's entry now, or null when it isn't logged: for a song that plays without a change before it. */
    current: () => Entry | null;
    /** Runs `settle` right after the player has said why it moved on (setTimeout 0 in the app). */
    defer: (settle: () => void) => void;
    finished: (play: ListenedPlay, entry: Entry) => void;
    id: () => string;
    /** Unix seconds. */
    now: () => number;
    /** True when the user clicked this very song, and not the album or list it is in. */
    picked: (entry: Entry) => boolean;
    /** The play the last run of the app ended in. */
    resume?: () => null | { end_pos: number; id: string; song_id: string };
    /** How long before its end a song may already hand over to the next one (crossfade). */
    tail: () => number;
}

export type StartReason =
    'auto' | 'next' | 'picked' | 'previous' | 'repeat' | 'restart' | 'resumed' | 'started';

/** A longer step of the position is a jump, not listening (the scrobble hook's rule). */
const MAX_STEP_SEC = 5;
/** The first step is shorter: the same audio may go on from where another queue entry left it. */
const MAX_FIRST_STEP_SEC = 2.5;
const LONG_PAUSE_SEC = 30 * 60;
/** More parts than this only add to the listened time. */
const MAX_RANGES = 100;
const MIN_LISTENED_SEC = 1;
const NEAR_END_SEC = 5;
/** Going back to the start after this much is a new play, as for the scrobble hook. */
const RESTART_AFTER_SEC = 10;
const RESUME_WITHIN_SEC = 15;
/** Positions below this are the start of the song. */
const START_SEC = 1;

interface Open<Entry> {
    entry: Entry;
    /** The first play since the app started: only this one can go on from the last run. */
    first: boolean;
    lastSoundAt: number;
    pausedAt: null | number;
    play: Omit<ListenedPlay, 'end_pos' | 'end_reason' | 'ended_at'>;
    pos: number;
    /** The last counted step, taken back when it turns out to be a short jump. */
    step: null | { from: number; newRange: boolean; to: number };
}

const round = (sec: number) => Math.round(sec * 10) / 10;

export const createListeningTracker = <Entry extends ListenedEntry>(
    deps: ListeningTrackerDeps<Entry>,
) => {
    let entry: Entry | null = null;
    // the entry now isn't logged: not asked for again on each tick, only after the next change
    let unlogged = false;
    let open: null | Open<Entry> = null;
    let startReason: StartReason = 'started';
    let continues: null | string = null;
    let resumeAsked = false;
    // the position fell to 0: what comes next says whether the song changes, restarts or starts another round
    let fellToStart = false;
    // a play that is over, waiting for the reason
    let leaving: null | { open: Open<Entry>; reason: EndReason | null; restart: boolean } = null;
    let settling = false;

    const nearEnd = ({ entry: song, pos }: Open<Entry>) =>
        song.durationSec <= 0 || song.durationSec - pos <= deps.tail() + NEAR_END_SEC;

    const record = (from: Open<Entry>, reason: EndReason): ListenedPlay => ({
        ...from.play,
        end_pos: round(from.pos),
        end_reason: reason,
        ended_at: from.lastSoundAt,
        listened: round(from.play.listened),
        paused: Math.round(from.play.paused),
        ranges: from.play.ranges.map(([a, b]) => [round(a), round(b)]),
        start_pos: round(from.play.start_pos),
    });

    const save = (from: Open<Entry>, reason: EndReason) => {
        if (from.play.listened >= MIN_LISTENED_SEC) deps.finished(record(from, reason), from.entry);
    };

    const settle = () => {
        settling = false;
        const last = leaving;
        leaving = null;
        if (last) save(last.open, last.reason ?? (nearEnd(last.open) ? 'finished' : 'error'));
    };

    const settleSoon = () => {
        if (settling) return;
        settling = true;
        deps.defer(() => {
            // settled early: nothing is left to do
            if (settling) settle();
        });
    };

    /** The open play is over. Its reason comes with the call, or from what the player says next. */
    const leave = (reason: EndReason | null, restart = false) => {
        fellToStart = false;
        if (!open) return;
        if (leaving) settle();
        leaving = { open, reason, restart };
        open = null;
        settleSoon();
    };

    const begin = (song: Entry, from: number) => {
        // what a restart of the app interrupted goes on as the same listening
        const first = !resumeAsked;
        if (first) {
            resumeAsked = true;
            const last = deps.resume?.();
            if (
                last &&
                last.song_id === song.id &&
                Math.abs(last.end_pos - from) <= RESUME_WITHIN_SEC
            ) {
                startReason = 'resumed';
                continues = last.id;
            }
        }
        const now = deps.now();
        open = {
            entry: song,
            first,
            lastSoundAt: now,
            pausedAt: null,
            play: {
                continues,
                duration: song.durationSec > 0 ? round(song.durationSec) : null,
                id: deps.id(),
                listened: 0,
                paused: 0,
                pauses: 0,
                ranges: [],
                song_id: song.id,
                start_pos: from,
                start_reason: startReason,
                started_at: now,
            },
            pos: from,
            step: null,
        };
        continues = null;
    };

    /** A jump before a second was heard: late ticks of the song before, or the position an app start restores.
     * The play begins again where it really sounds. */
    const beginAgain = () => {
        if (!open || open.play.listened >= MIN_LISTENED_SEC) return false;
        startReason = open.play.start_reason;
        continues = open.play.continues;
        if (open.first) resumeAsked = false;
        open = null;
        return true;
    };

    const heard = (at: Open<Entry>, from: number, to: number) => {
        const { ranges } = at.play;
        const last = ranges[ranges.length - 1];
        const newRange = (!last || last[1] !== from) && ranges.length < MAX_RANGES;
        if (newRange) ranges.push([from, to]);
        else if (last[1] === from) last[1] = to;
        at.play.listened += to - from;
        at.lastSoundAt = deps.now();
        at.step = { from, newRange, to };
    };

    const takeBack = (at: Open<Entry>) => {
        if (!at.step) return;
        const { from, newRange, to } = at.step;
        const { ranges } = at.play;
        if (newRange) ranges.pop();
        else if (ranges[ranges.length - 1][1] === to) ranges[ranges.length - 1][1] = from;
        at.play.listened -= to - from;
        at.pos = from;
        at.step = null;
    };

    return {
        /** The player moved because the user asked: the reason for the play that just ended. */
        moved: (how: 'next' | 'picked' | 'previous') => {
            const reason = how === 'picked' ? 'picked_other' : how;
            if (open) leave(reason);
            else if (leaving) leaving.reason = reason;
            startReason =
                how !== 'picked' ? how : !entry || deps.picked(entry) ? 'picked' : 'started';
        },
        paused: () => {
            if (!open || open.pausedAt !== null) return;
            open.pausedAt = deps.now();
            open.play.pauses += 1;
        },
        played: () => {
            if (!open || open.pausedAt === null) return;
            const sec = deps.now() - open.pausedAt;
            open.pausedAt = null;
            if (sec <= LONG_PAUSE_SEC) {
                open.play.paused += sec;
                return;
            }
            // the pause that ended the listening is not one inside it
            open.play.pauses -= 1;
            const { id } = open.play;
            leave('paused_long');
            startReason = 'resumed';
            continues = id;
        },
        /** The play that is on now. */
        playId: () => open?.play.id ?? null,
        /** `prev`: the position before this one, as the timestamp store gives both. */
        progress: (sec: number, prev: number) => {
            if (!entry && !unlogged && sec > 0) {
                entry = deps.current();
                unlogged = !entry;
            }
            if (!entry) return;

            if (sec < START_SEC && prev >= START_SEC) {
                // the player puts the position back to 0 before it says why: the last real one is kept
                fellToStart = true;
                return;
            }

            if (open && fellToStart && !beginAgain()) {
                // nothing followed and it sounds again: another round of the same entry
                leave(nearEnd(open) ? 'finished' : 'restart');
                startReason = 'repeat';
            }
            fellToStart = false;
            // a jump: where it lands is only known to sound at the next tick
            if (open && Math.abs(sec - open.pos) > MAX_STEP_SEC && beginAgain()) return;

            const from = open
                ? open.pos
                : sec < prev || sec - prev > MAX_FIRST_STEP_SEC
                  ? sec
                  : prev;
            const step = sec - from;
            if (!open) {
                if (step <= 0) return;
                begin(entry, from);
            }
            const now = open!;
            if (step > 0 && step <= MAX_STEP_SEC) heard(now, from, sec);
            else now.step = null;
            now.pos = sec;
        },
        queueCleared: () => {
            if (open) leave('queue_cleared');
            else if (leaving) leaving.reason ??= 'queue_cleared';
        },
        /** Repeat one: the round is over, the same song starts again. */
        repeated: () => {
            leave('finished');
            startReason = 'repeat';
        },
        seeked: (sec: number) => {
            if (!open) return;
            // the store takes the new position before the seek is announced: a short jump was counted as heard
            if (open.step && Math.abs(open.step.to - sec) < 0.01) takeBack(open);
            if (beginAgain()) return;
            if (sec < START_SEC && open.pos > RESTART_AFTER_SEC) {
                // back to the start, or the first half of a stop: `stopped` says so right after
                leave('restart', true);
                startReason = 'restart';
                return;
            }
            fellToStart = false;
            open.pos = sec;
            open.step = null;
        },
        /** The open play as it is now, to be kept in case the app closes. */
        snapshot: (): null | { entry: Entry; play: ListenedPlay } =>
            open && open.play.listened >= MIN_LISTENED_SEC
                ? { entry: open.entry, play: record(open, 'app_closed') }
                : null,
        /** null: nothing in the player, or an entry that isn't logged (private mode, a podcast). */
        songChanged: (next: Entry | null) => {
            leave(null);
            entry = next;
            unlogged = !next;
            startReason = 'auto';
            continues = null;
        },
        stopped: () => {
            if (open) {
                leave(nearEnd(open) ? 'finished' : 'stopped');
                startReason = 'repeat';
                return;
            }
            if (leaving?.restart) {
                // the seek to 0 belonged to this stop
                leaving.reason = nearEnd(leaving.open) ? 'finished' : 'stopped';
                leaving.restart = false;
                startReason = 'repeat';
                return;
            }
            // the end of the queue: the player shows its first song again, or Next was pressed on the last one
            if (leaving && !leaving.reason && !nearEnd(leaving.open)) leaving.reason = 'next';
            startReason = 'started';
        },
        /** Stops logging this entry at once (private mode); what was heard until now is kept. */
        unlog: () => {
            leave('stopped');
            settle();
            entry = null;
            unlogged = true;
        },
        /** Logging is allowed again: the entry is asked for at the next tick. */
        watch: () => {
            entry = null;
            unlogged = false;
            startReason = 'started';
        },
    };
};

export type ListeningTracker = ReturnType<typeof createListeningTracker>;
