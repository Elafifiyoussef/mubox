import { persist } from 'zustand/middleware';
import { createWithEqualityFn } from 'zustand/traditional';

import { ItemStatus, SortKey } from '/@/renderer/features/mubox/lib/activity-items';

export type ListName = 'activity' | 'recent';

export interface ListView {
    sort: SortKey;
    sources: string[];
    statuses: ItemStatus[];
    view: 'grid' | 'list';
}

/** Filters are not saved: one kept from another day could hide a new download's songs. */
interface DownloaderViewState {
    activity: ListView;
    recent: ListView;
    recentOpen: boolean;
    setRecentOpen: (open: boolean) => void;
    setView: (list: ListName, patch: Partial<ListView>) => void;
}

const DEFAULT_VIEW: ListView = { sort: 'newest', sources: [], statuses: [], view: 'grid' };
const DEFAULT_ACTIVITY: ListView = { ...DEFAULT_VIEW, sort: 'status' };

export const useDownloaderViewStore = createWithEqualityFn<DownloaderViewState>()(
    persist(
        (set) => ({
            activity: DEFAULT_ACTIVITY,
            recent: DEFAULT_VIEW,
            recentOpen: false,
            setRecentOpen: (recentOpen) => set({ recentOpen }),
            setView: (list, patch) =>
                set((state) =>
                    list === 'activity'
                        ? { activity: { ...state.activity, ...patch } }
                        : { recent: { ...state.recent, ...patch } },
                ),
        }),
        {
            merge: (saved, current) => {
                const kept = (saved ?? {}) as Partial<
                    Pick<DownloaderViewState, 'activity' | 'recent'>
                >;
                const open = (view: ListView | undefined, base: ListView): ListView => ({
                    ...base,
                    ...view,
                    sources: [],
                    statuses: [],
                });
                return {
                    ...current,
                    activity: open(kept.activity, current.activity),
                    recent: open(kept.recent, current.recent),
                };
            },
            // Version 2 made status Activity's default order.
            migrate: (saved, version) => {
                const kept = (saved ?? {}) as Pick<DownloaderViewState, 'activity' | 'recent'>;
                if (version < 2 && kept.activity) {
                    return { ...kept, activity: { ...kept.activity, sort: 'status' as const } };
                }
                return kept;
            },
            name: 'store_mubox_downloader_view',
            partialize: (state) => ({
                activity: { ...state.activity, sources: [], statuses: [] },
                recent: { ...state.recent, sources: [], statuses: [] },
            }),
            version: 2,
        },
    ),
);
