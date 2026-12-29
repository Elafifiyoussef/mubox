import { persist } from 'zustand/middleware';
import { createWithEqualityFn } from 'zustand/traditional';

import {
    advance,
    defaultTourState,
    markDismissed,
    markSkipped,
    markStarted,
    restartAll,
    setAutoOffer,
    startRun,
    type TourDirection,
} from '/@/renderer/features/tours/tour-logic';
import { getTour } from '/@/renderer/features/tours/tour-registry';
import { TourRun, TourSavedState } from '/@/renderer/features/tours/tour-types';

interface TourStore extends TourSavedState {
    actions: {
        back: () => void;
        dismiss: (tourId: string) => void;
        next: () => void;
        restartAll: () => void;
        setAutoOffer: (autoOffer: boolean) => void;
        skip: () => void;
        start: (tourId: string) => void;
        targetMissing: () => void;
    };
    direction: TourDirection;
    run: null | TourRun;
}

const saved = (state: TourStore): TourSavedState => ({
    autoOffer: state.autoOffer,
    offerRequested: state.offerRequested,
    progress: state.progress,
});

export const useTourStore = createWithEqualityFn<TourStore>()(
    persist(
        (set, get) => {
            const runTour = () => {
                const run = get().run;
                const tour = run && getTour(run.tourId);
                return run && tour ? { run, tour } : null;
            };

            const go = (direction: TourDirection, missing: boolean) => {
                const current = runTour();
                if (!current) return;
                const next = advance(saved(get()), current.run, current.tour, direction, missing);
                set({ ...next.saved, direction: next.direction, run: next.run });
            };

            return {
                ...defaultTourState(),
                actions: {
                    back: () => go(-1, false),
                    dismiss: (tourId) => {
                        const tour = getTour(tourId);
                        if (tour) set(markDismissed(saved(get()), tour));
                    },
                    next: () => go(1, false),
                    restartAll: () => set({ ...restartAll(saved(get())), run: null }),
                    setAutoOffer: (autoOffer) => set(setAutoOffer(saved(get()), autoOffer)),
                    skip: () => {
                        const current = runTour();
                        if (!current) return;
                        set({
                            ...markSkipped(saved(get()), current.tour, current.run.index),
                            run: null,
                        });
                    },
                    start: (tourId) => {
                        const tour = getTour(tourId);
                        if (!tour) return;
                        set({
                            ...markStarted(saved(get()), tour),
                            direction: 1,
                            run: startRun(tourId),
                        });
                    },
                    targetMissing: () => go(get().direction, true),
                },
                direction: 1,
                run: null,
            };
        },
        {
            name: 'store_mubox_tours',
            partialize: (state) => saved(state),
            version: 1,
        },
    ),
);

/** Outside React: whether this tour runs now. */
export const isTourRunning = (tourId: string) => useTourStore.getState().run?.tourId === tourId;

export const useTourActions = () => useTourStore((state) => state.actions);
