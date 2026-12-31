import { useEffect } from 'react';

import { useTourStore } from '/@/renderer/features/tours/store/tour.store';
import { shouldAutoStart } from '/@/renderer/features/tours/tour-logic';
import { getTour } from '/@/renderer/features/tours/tour-registry';

/**
 * Call on a screen that has a feature tour: it starts the first time someone opens that screen, and ends
 * when they leave it. `enabled`: false while the screen has nothing to show this user.
 */
export const useFeatureTour = (tourId: string, enabled = true) => {
    useEffect(() => {
        const tour = getTour(tourId);
        const state = useTourStore.getState();
        if (enabled && tour && shouldAutoStart(state, tour, Boolean(state.run))) {
            state.actions.start(tourId);
        }
    }, [enabled, tourId]);

    useEffect(
        () => () => {
            const { actions, run } = useTourStore.getState();
            if (run?.tourId === tourId) actions.skip();
        },
        [tourId],
    );
};

/** True while a tour of this screen runs, so the screen can show its sample items. */
export const useTourSample = (tourId: string) =>
    useTourStore((state) => state.run?.tourId === tourId);

/** The id of the step this tour is on, or undefined while it doesn't run. */
export const useTourStep = (tourId: string) =>
    useTourStore((state) =>
        state.run?.tourId === tourId ? getTour(tourId)?.steps[state.run.index]?.id : undefined,
    );
