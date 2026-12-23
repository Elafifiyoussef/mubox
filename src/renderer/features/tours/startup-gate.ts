export const RELEASE_NOTES_TIMEOUT_MS = 5000;

export type ReleaseNotesOutcome =
    'done' | 'empty' | 'failed' | 'late' | 'new-install' | 'seen' | 'shown';

export type ReleaseNotesStart = 'fetch' | 'new-install' | 'seen';

export interface StartupGate {
    isOpen: () => boolean;
    open: () => void;
    wait: () => Promise<void>;
}

export const createGate = (): StartupGate => {
    let opened = false;
    let release = () => {};
    const ready = new Promise<void>((resolve) => {
        release = resolve;
    });
    return {
        isOpen: () => opened,
        open: () => {
            opened = true;
            release();
        },
        wait: () => ready,
    };
};

/** Opens once the startup release notes are closed, or once they will not show this launch. */
export const releaseNotesGate = createGate();

/** `stored` is the raw localStorage value, saved as JSON (with quotes). */
export const releaseNotesStart = (stored: null | string, version: string): ReleaseNotesStart => {
    if (stored === null) return 'new-install';
    return stored === JSON.stringify(version) ? 'seen' : 'fetch';
};

export const runReleaseNotesStartup = async (deps: {
    fetchNotes: (timeoutMs: number) => Promise<null | string | undefined>;
    gate: StartupGate;
    isCancelled?: () => boolean;
    now: () => number;
    open: (onClosed: () => void) => void;
    readStored: () => null | string;
    saveVersion: () => void;
    timeoutMs?: number;
    tourBusy: () => boolean;
    version: string;
}): Promise<ReleaseNotesOutcome> => {
    const { gate } = deps;
    const timeoutMs = deps.timeoutMs ?? RELEASE_NOTES_TIMEOUT_MS;
    if (gate.isOpen()) return 'done';

    const start = releaseNotesStart(deps.readStored(), deps.version);
    if (start === 'new-install') {
        deps.saveVersion();
        gate.open();
        return 'new-install';
    }
    if (start === 'seen') {
        gate.open();
        return 'seen';
    }

    const startedAt = deps.now();
    let body: null | string | undefined;
    try {
        body = await deps.fetchNotes(timeoutMs);
    } catch {
        gate.open();
        return 'failed';
    }
    if (deps.isCancelled?.()) {
        gate.open();
        return 'done';
    }
    if (!body?.trim()) {
        gate.open();
        return 'empty';
    }
    // too slow, or something else took the screen meanwhile: skip, and leave the version unseen
    if (gate.isOpen() || deps.now() - startedAt > timeoutMs || deps.tourBusy()) {
        gate.open();
        return 'late';
    }
    deps.open(() => gate.open());
    return 'shown';
};

/** The first-launch offer waits for the release notes; Restart all tours asks for it at once. */
export const offerReady = (offerRequested: boolean, gate: StartupGate) =>
    offerRequested ? Promise.resolve() : gate.wait();
