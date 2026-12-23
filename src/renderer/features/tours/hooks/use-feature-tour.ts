import { useEffect } from 'react';

import { useTourStore } from '/@/renderer/features/tours/store/tour.store';
import { shouldAutoStart } from '/@/renderer/features/tours/tour-logic';
import { getTour } from '/@/renderer/features/tours/tour-registry';

/** Call on a screen that has a feature tour: it starts the first time someone opens that screen. */
export const useFeatureTour = (tourId: string) => {
    useEffect(() => {
        const tour = getTour(tourId);
        const state = useTourStore.getState();
        if (tour && shouldAutoStart(state, tour, Boolean(state.run))) {
            state.actions.start(tourId);
        }
    }, [tourId]);
};

/** True while a tour of this screen runs, so the screen can show its sample items. */
export const useTourSample = (tourId: string) =>
    useTourStore((state) => state.run?.tourId === tourId);
