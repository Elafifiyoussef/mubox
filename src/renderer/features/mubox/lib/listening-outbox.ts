/**
 * Keeps finished plays and actions on this device until the backend has confirmed them, and the open play in case
 * the app closes. No imports on purpose, like listening.ts: unit tested in listening-outbox.test.ts.
 */

export interface OutboxAccount {
    server: string;
    user: string;
}

export interface OutboxDeps {
    /** The only window using this storage (the desktop app): a play left open is always from an earlier run. */
    alone: boolean;
    log: (message: string, meta?: Record<string, unknown>) => void;
    /** Unix seconds. */
    now: () => number;
    /** Resolves with the ids the backend is done with, saved or refused. Throws when it could not take them. */
    send: (items: OutboxItem[]) => Promise<string[]>;
    storage: Pick<Storage, 'getItem' | 'setItem'>;
    /** One id per window. */
    window: string;
}

export interface OutboxItem extends OutboxAccount {
    data: Record<string, unknown> & { id: string };
    kind: 'action' | 'play';
    /** The song's details, for a play. */
    song?: Record<string, unknown> & { song_id: string };
}

interface OpenPlay {
    at: number;
    item: OutboxItem;
}

export const OUTBOX_KEY = 'store_mubox_listening';
export const OPEN_KEY = 'store_mubox_listening_open';
export const GROUP = 100;
export const MAX_WAITING = 2000;
/** Another window that hasn't kept its play for this long is gone (hidden tabs only wake up once a minute). */
export const GONE_AFTER_SEC = 180;

export const createListeningOutbox = (deps: OutboxDeps) => {
    let sending = false;

    const read = <T>(key: string, empty: T): T => {
        try {
            return (JSON.parse(deps.storage.getItem(key) ?? 'null') as null | T) ?? empty;
        } catch {
            return empty;
        }
    };

    const waiting = () => {
        const items = read<OutboxItem[]>(OUTBOX_KEY, []);
        return Array.isArray(items) ? items : [];
    };

    /** The oldest go first when there are too many, or no room is left. */
    const keep = (items: OutboxItem[]) => {
        let left = items.slice(-MAX_WAITING);
        if (left.length < items.length) {
            deps.log('Listening data: too many plays waiting, the oldest are dropped', {
                dropped: items.length - left.length,
            });
        }
        for (;;) {
            try {
                deps.storage.setItem(OUTBOX_KEY, JSON.stringify(left));
                return;
            } catch {
                if (left.length === 0) return;
                deps.log('Listening data: no room left, the oldest plays are dropped', {
                    waiting: left.length,
                });
                left = left.slice(Math.ceil(left.length / 2));
            }
        }
    };

    const keepOpen = (plays: Record<string, OpenPlay>) => {
        try {
            deps.storage.setItem(OPEN_KEY, JSON.stringify(plays));
        } catch {
            // no room: only this safety copy is missing
        }
    };

    const add = (item: OutboxItem) => {
        const items = waiting();
        if (!items.some((other) => other.data.id === item.data.id)) keep([...items, item]);
    };

    return {
        /** Saves a finished play or an action. A play is no longer open after this. */
        add: (item: OutboxItem) => {
            add(item);
            const plays = read<Record<string, OpenPlay>>(OPEN_KEY, {});
            if (plays[deps.window]?.item.data.id !== item.data.id) return;
            delete plays[deps.window];
            keepOpen(plays);
        },
        /** Plays whose window is gone were cut off by a close or a crash. Returns this window's own one. */
        collectLost: (starting: boolean): null | OutboxItem => {
            const plays = read<Record<string, OpenPlay>>(OPEN_KEY, {});
            let latest: null | OpenPlay = null;
            let changed = false;
            for (const [window, play] of Object.entries(plays)) {
                const mine = window === deps.window;
                const gone = deps.now() - play.at > GONE_AFTER_SEC;
                if (mine ? !starting : !gone && !(starting && deps.alone)) continue;
                add(play.item);
                delete plays[window];
                changed = true;
                if ((mine || deps.alone) && (!latest || play.at > latest.at)) latest = play;
            }
            if (changed) keepOpen(plays);
            return latest?.item ?? null;
        },
        /** The open play as it is now (null: none). */
        setOpen: (item: null | OutboxItem) => {
            const plays = read<Record<string, OpenPlay>>(OPEN_KEY, {});
            if (!item && !plays[deps.window]) return;
            if (item) plays[deps.window] = { at: deps.now(), item };
            else delete plays[deps.window];
            keepOpen(plays);
        },
        size: () => waiting().length,
        /** Sends this account's items in groups; what the backend didn't take stays for the next time. */
        sync: async ({ server, user }: OutboxAccount) => {
            if (sending) return;
            sending = true;
            try {
                for (;;) {
                    const group = waiting()
                        .filter((item) => item.server === server && item.user === user)
                        .slice(0, GROUP);
                    if (group.length === 0) return;
                    const done = new Set(await deps.send(group));
                    // read again: plays may have been added while this was on its way
                    keep(waiting().filter((item) => !done.has(item.data.id)));
                    if (!group.some((item) => done.has(item.data.id))) return;
                }
            } finally {
                sending = false;
            }
        },
    };
};

export type ListeningOutbox = ReturnType<typeof createListeningOutbox>;
