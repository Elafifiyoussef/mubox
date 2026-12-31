import type {
    Tour,
    TourProgress,
    TourRun,
    TourSavedState,
    TourStatus,
    TourStep,
} from './tour-types';

export interface Rect {
    height: number;
    left: number;
    top: number;
    width: number;
}

export type TourDirection = -1 | 1;

export type TourKeyAction = 'back' | 'next' | 'skip';

export const TARGET_WAIT_MS = 1500;
export const TARGET_POLL_MS = 100;
/** A feature tour's first step, when Help opens the tour's screen: that may still have to load. */
export const SCREEN_WAIT_MS = 5000;

export const defaultTourState = (): TourSavedState => ({
    autoOffer: true,
    offerRequested: false,
    progress: {},
});

export const isOutdated = (progress: TourProgress | undefined, tour: Tour) =>
    !progress || progress.version < tour.version;

export const shouldOfferFirstLaunch = (saved: TourSavedState, tour: Tour, running: boolean) =>
    tour.kind === 'first-launch' &&
    !running &&
    (saved.offerRequested || (saved.autoOffer && isOutdated(saved.progress[tour.id], tour)));

export const shouldAutoStart = (saved: TourSavedState, tour: Tour, running: boolean) =>
    tour.kind === 'feature' &&
    !running &&
    saved.autoOffer &&
    isOutdated(saved.progress[tour.id], tour);

const withProgress = (
    saved: TourSavedState,
    tour: Tour,
    status: TourStatus,
    lastStep: number,
): TourSavedState => ({
    ...saved,
    offerRequested: tour.kind === 'first-launch' ? false : saved.offerRequested,
    progress: { ...saved.progress, [tour.id]: { lastStep, status, version: tour.version } },
});

export const markStarted = (saved: TourSavedState, tour: Tour) =>
    withProgress(saved, tour, 'started', 0);

export const recordStep = (saved: TourSavedState, tour: Tour, index: number) =>
    withProgress(saved, tour, saved.progress[tour.id]?.status ?? 'started', index);

export const markFinished = (saved: TourSavedState, tour: Tour, lastStep: number) =>
    withProgress(saved, tour, 'finished', lastStep);

export const markSkipped = (saved: TourSavedState, tour: Tour, lastStep: number) =>
    withProgress(saved, tour, 'skipped', lastStep);

export const markDismissed = (saved: TourSavedState, tour: Tour) =>
    withProgress(saved, tour, 'dismissed', 0);

export const restartAll = (saved: TourSavedState): TourSavedState => ({
    ...saved,
    offerRequested: true,
    progress: {},
});

export const setAutoOffer = (saved: TourSavedState, autoOffer: boolean): TourSavedState => ({
    ...saved,
    autoOffer,
});

export const startRun = (tourId: string): TourRun => ({ index: 0, missing: [], tourId });

const nextIndex = (run: TourRun, count: number, direction: TourDirection) => {
    let index = run.index + direction;
    while (index >= 0 && index < count && run.missing.includes(index)) index += direction;
    return index >= 0 && index < count ? index : null;
};

/** 'finish' past the last step; the same run when Back is pressed on the first one. */
export const moveRun = (run: TourRun, count: number, direction: TourDirection) => {
    const index = nextIndex(run, count, direction);
    if (index === null) return direction === 1 ? 'finish' : run;
    return { ...run, index };
};

/** The current step's target never showed up: leave it out and carry on the same way. */
export const skipMissingStep = (run: TourRun, count: number, direction: TourDirection) => {
    const marked = { ...run, missing: [...run.missing, run.index] };
    const index = nextIndex(marked, count, direction) ?? nextIndex(marked, count, 1);
    if (index === null) return 'finish';
    return { ...marked, index };
};

/** Next or Back (or a step whose target never showed up): the saved progress and the new run. */
export const advance = (
    saved: TourSavedState,
    run: TourRun,
    tour: Tour,
    direction: TourDirection,
    missing = false,
): { direction: TourDirection; run: null | TourRun; saved: TourSavedState } => {
    const count = tour.steps.length;
    const result = missing
        ? skipMissingStep(run, count, direction)
        : moveRun(run, count, direction);
    if (result === 'finish') {
        return { direction, run: null, saved: markFinished(saved, tour, run.index) };
    }
    return {
        direction: result.index >= run.index ? 1 : -1,
        run: result,
        saved: recordStep(saved, tour, result.index),
    };
};

export const stepPosition = (run: TourRun, count: number) => {
    const visible = Array.from({ length: count }, (_, i) => i).filter(
        (i) => !run.missing.includes(i),
    );
    return { position: visible.indexOf(run.index) + 1, total: visible.length };
};

export const isLastStep = (run: TourRun, count: number) => nextIndex(run, count, 1) === null;

export const isFirstStep = (run: TourRun, count: number) => nextIndex(run, count, -1) === null;

export const tourKeyAction = (key: string): null | TourKeyAction => {
    if (key === 'ArrowRight' || key === 'Enter') return 'next';
    if (key === 'ArrowLeft') return 'back';
    if (key === 'Escape') return 'skip';
    return null;
};

/** The part of a target its scrolling lists leave visible; all of it when they hide it completely. */
export const visiblePart = (box: Rect, lists: Rect[]): Rect => {
    let { left, top } = box;
    let right = box.left + box.width;
    let bottom = box.top + box.height;
    for (const list of lists) {
        left = Math.max(left, list.left);
        top = Math.max(top, list.top);
        right = Math.min(right, list.left + list.width);
        bottom = Math.min(bottom, list.top + list.height);
    }
    if (right <= left || bottom <= top) return box;
    return { height: bottom - top, left, top, width: right - left };
};

export const anchorSelector = (anchor: string) => `[data-tour="${anchor}"]`;

export const findTarget = <T>(step: TourStep, query: (selector: string) => null | T) => {
    for (const anchor of step.target) {
        const element = query(anchorSelector(anchor));
        if (element) return element;
    }
    return null;
};

export const targetWait = (tour: Tour, index: number) =>
    (tour.screen && index === 0) || tour.steps[index - 1]?.opensSettings
        ? SCREEN_WAIT_MS
        : TARGET_WAIT_MS;

export const waitForTarget = async <T>(
    step: TourStep,
    query: (selector: string) => null | T,
    options: {
        interval?: number;
        isCancelled?: () => boolean;
        sleep?: (ms: number) => Promise<void>;
        timeout?: number;
    } = {},
) => {
    const interval = options.interval ?? TARGET_POLL_MS;
    const timeout = options.timeout ?? TARGET_WAIT_MS;
    const sleep = options.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
    for (let waited = 0; ; waited += interval) {
        if (options.isCancelled?.()) return null;
        const element = findTarget(step, query);
        if (element || waited >= timeout) return element;
        await sleep(interval);
    }
};

export const tourMenuEntries = (tours: Tour[], progress: TourSavedState['progress']) =>
    tours.map((tour) => ({
        finished: progress[tour.id]?.status === 'finished' && !isOutdated(progress[tour.id], tour),
        id: tour.id,
        titleKey: tour.titleKey,
    }));
