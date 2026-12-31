import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { createWithEqualityFn } from 'zustand/traditional';

import { cleanupQueries, CleanupRun } from '/@/renderer/features/mubox/api/cleanup-api';
import { muboxQueries, useQueuePause } from '/@/renderer/features/mubox/api/mubox-api';
import { MuboxPath } from '/@/renderer/features/mubox/constants';
import { useBatchCounts } from '/@/renderer/features/mubox/downloader/batch-ring';
import { RunPartCounts, runParts } from '/@/renderer/features/mubox/lib/run-parts';
import {
    downloaderKind,
    healthKind,
    isLost,
    NEW_WATCH,
    SidebarKind,
    Watch,
    watchDownloads,
    watchMiss,
    watchRun,
    watchSeen,
} from '/@/renderer/features/mubox/lib/sidebar-status';

const ACTIVE_MS = 3000;
/** Downloads started elsewhere show within a minute, and a lost mubox is noticed. */
const IDLE_MS = 60_000;
const LOST_MS = 10_000;

export interface SidebarStatus {
    /** Things waiting for you: the number beside the name. */
    attention: number;
    counts: RunPartCounts;
    done: number;
    kind: SidebarKind;
    /** mubox does not answer. */
    lost: boolean;
    run?: CleanupRun | null;
    total: number;
}

interface WatchState {
    download: Watch;
    health: Watch;
    update: (id: 'download' | 'health', step: (watch: Watch) => Watch) => void;
}

/** Kept outside the sidebar, which mounts again when it is collapsed. */
const useWatchStore = createWithEqualityFn<WatchState>()((set) => ({
    download: NEW_WATCH,
    health: NEW_WATCH,
    update: (id, step) => set((state) => ({ [id]: step(state[id]) })),
}));

const useSeen = (id: 'download' | 'health', path: string) => {
    const update = useWatchStore((state) => state.update);
    const open = useLocation().pathname === path;
    useEffect(() => {
        if (open) update(id, watchSeen);
    }, [id, open, update]);
    return open;
};

export const useDownloaderStatus = (enabled: boolean): SidebarStatus => {
    const watch = useWatchStore((state) => state.download);
    const update = useWatchStore((state) => state.update);
    const open = useSeen('download', MuboxPath.DOWNLOAD);
    const { data, dataUpdatedAt, errorUpdatedAt } = useQuery({
        ...muboxQueries.jobs(),
        enabled,
        refetchInterval: (query) => {
            if (query.state.status === 'error') return LOST_MS;
            const { counts, pause } = query.state.data ?? {};
            const active = (counts?.queued ?? 0) + (counts?.running ?? 0) > 0;
            return active || pause?.paused ? ACTIVE_MS : IDLE_MS;
        },
    });
    const { data: finds } = useQuery({ ...muboxQueries.finds(), enabled });
    const pause = useQueuePause(enabled);
    const held = !!pause?.held;
    const paused = !!pause?.paused;
    const counts = useBatchCounts(enabled);

    const active = counts.waiting > 0;
    const finished = (data?.counts.done ?? 0) + (data?.counts.skipped ?? 0);
    const changed = [...(data?.jobs ?? []), ...(finds?.finds ?? [])].reduce(
        (latest, item) => Math.max(latest, item.updated),
        0,
    );
    const progress = `${finished} ${counts.waiting} ${changed}`;
    useEffect(() => {
        if (!dataUpdatedAt) return;
        update('download', (current) =>
            watchDownloads(current, {
                active,
                at: dataUpdatedAt,
                finished,
                open,
                paused: held || paused,
                progress,
            }),
        );
    }, [active, dataUpdatedAt, finished, held, open, paused, progress, update]);
    useEffect(() => {
        if (errorUpdatedAt) update('download', watchMiss);
    }, [errorUpdatedAt, update]);

    const attention = counts.toCheck + counts.failed - counts.canceled;
    return {
        attention,
        counts: {
            changed: 0,
            failed: counts.failed,
            fine: counts.done,
            left: counts.waiting,
            review: counts.toCheck,
        },
        done: counts.done,
        kind: downloaderKind(watch, attention, paused, held),
        lost: isLost(watch),
        total: counts.done + counts.failed + counts.toCheck + counts.waiting,
    };
};

export const useHealthStatus = (enabled: boolean): SidebarStatus => {
    const watch = useWatchStore((state) => state.health);
    const update = useWatchStore((state) => state.update);
    const open = useSeen('health', MuboxPath.HEALTH);
    // read by useCleanupAttention, which also says how often
    const { data, dataUpdatedAt, errorUpdatedAt } = useQuery({
        ...cleanupQueries.summary(),
        enabled,
        refetchInterval: false,
    });
    const run = data?.status.run ?? null;
    const active = !!data?.status.running;
    const progress = run ? `${run.id} ${run.done} ${run.errors} ${run.current ?? ''}` : '';
    useEffect(() => {
        if (!dataUpdatedAt) return;
        update('health', (current) =>
            watchRun(current, { active, at: dataUpdatedAt, open, progress, run }),
        );
    }, [active, dataUpdatedAt, open, progress, run, update]);
    useEffect(() => {
        if (errorUpdatedAt) update('health', watchMiss);
    }, [errorUpdatedAt, update]);

    return {
        attention: data?.attention ?? 0,
        // how many have a card now is in the review list, too large to read here: the run's own count will do
        counts: runParts(
            run ?? { done: 0, errors: 0, state: '', total: 0 },
            [],
            Array.from({ length: run?.reviewed ?? 0 }, (_, index) => String(index)),
        ),
        done: run?.done ?? 0,
        kind: healthKind(watch, run?.state),
        lost: isLost(watch),
        run,
        total: run?.total ?? 0,
    };
};
