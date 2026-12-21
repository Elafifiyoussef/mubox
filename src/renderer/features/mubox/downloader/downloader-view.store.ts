import { persist } from 'zustand/middleware';
import { createWithEqualityFn } from 'zustand/traditional';

import { ItemStatus, SortKey } from '/@/renderer/features/mubox/lib/activity-items';

export type ListName = 'activity' | 'recent';

/** How one list of the Downloader shows: cards or rows, its order and its filter. */
export interface ListView {
    sort: SortKey;
    /** albums or playlists to show (Recently downloaded); none: all */
    sources: string[];
    /** statuses to show (Activity); none: all */
    statuses: ItemStatus[];
    view: 'grid' | 'list';
}

/**
 * How Activity and Recently downloaded show, kept on this PC with the app's other saved settings: cards or rows and
 * the order. Not the filters: a filter kept from another day could hide the songs of a new download, so each list
 * opens with everything shown. Whether Recently downloaded is open is not kept either (it opens closed).
 */
interface DownloaderViewState {
    activity: ListView;
    recent: ListView;
    recentOpen: boolean;
    setRecentOpen: (open: boolean) => void;
    setView: (list: ListName, patch: Partial<ListView>) => void;
}

const DEFAULT_VIEW: ListView = { sort: 'newest', sources: [], statuses: [], view: 'grid' };
// Activity shows what needs the user first (a pick, a failure), then what is moving, then what is settled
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
            // a filter saved before (older versions kept it) is dropped too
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
            // version 2: Activity's default order is by status; an order kept by version 1 was its newest first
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
