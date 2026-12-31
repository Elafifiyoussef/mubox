/**
 * Pure logic of the last run's circle on Library Health: every song of the run in exactly one part, and
 * the parts as arcs. Unit tested without React.
 */

export const RUN_PARTS = ['fine', 'changed', 'review', 'failed', 'left'] as const;

export type RunPart = (typeof RUN_PARTS)[number];

export type RunPartCounts = Record<RunPart, number>;

interface RunNumbers {
    done: number;
    errors: number;
    state: string;
    total: number;
}

/**
 * A song with an open card is to review, also when some of its fields were changed. What a failed run did
 * not get to counts as failed; what a stopped run did not get to is left.
 */
export const runParts = (run: RunNumbers, changed: string[], open: string[]): RunPartCounts => {
    const reached = Math.min(run.total, run.done + run.errors);
    const waiting = new Set(open);
    const failed = Math.min(reached, run.errors);
    const review = Math.min(reached - failed, waiting.size);
    const changedOnly = new Set(changed.filter((id) => !waiting.has(id))).size;
    const settled = Math.min(reached - failed - review, changedOnly);
    const rest = run.total - reached;
    return {
        changed: settled,
        failed: failed + (run.state === 'failed' ? rest : 0),
        fine: reached - failed - review - settled,
        left: run.state === 'failed' ? 0 : rest,
        review,
    };
};

/** Gap between two parts and the least a part takes with it, in hundredths of the circle. */
const GAP = 2;
const LEAST = 7;

/** The parts that have songs, around the circle; a small one is drawn wide enough to be seen. */
export const ringArcs = (counts: RunPartCounts) => {
    const shown = RUN_PARTS.filter((part) => counts[part] > 0);
    const total = shown.reduce((n, part) => n + counts[part], 0);
    const isSmall = (part: RunPart) => (counts[part] / total) * 100 < LEAST;
    const small = shown.filter(isSmall);
    const large = shown.filter((part) => !isSmall(part)).reduce((n, part) => n + counts[part], 0);
    const room = 100 - small.length * LEAST;
    const gap = shown.length > 1 ? GAP : 0;
    let start = 0;
    return shown.map((part) => {
        const share = isSmall(part) ? LEAST : (counts[part] / large) * room;
        const arc = { length: share - gap, part, start };
        start += share;
        return arc;
    });
};
