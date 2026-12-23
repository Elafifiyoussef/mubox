import { useEffect } from 'react';

import {
    isOfferOpen,
    openFirstLaunchOffer,
} from '/@/renderer/features/tours/components/first-launch-offer';
import { TourPlayer } from '/@/renderer/features/tours/components/tour-player';
import { offerReady, releaseNotesGate } from '/@/renderer/features/tours/startup-gate';
import { useTourStore } from '/@/renderer/features/tours/store/tour.store';
import { shouldOfferFirstLaunch } from '/@/renderer/features/tours/tour-logic';
import { firstLaunchTour } from '/@/renderer/features/tours/tour-registry';

// lets the window finish drawing, or the release notes finish closing, before the popup shows
const OFFER_DELAY_MS = 800;

export const TourRoot = () => {
    const offerRequested = useTourStore((state) => state.offerRequested);

    useEffect(() => {
        const tour = firstLaunchTour();
        if (!tour) return;
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        offerReady(offerRequested, releaseNotesGate).then(() => {
            if (cancelled) return;
            timer = setTimeout(() => {
                const state = useTourStore.getState();
                if (isOfferOpen() || !shouldOfferFirstLaunch(state, tour, Boolean(state.run))) {
                    return;
                }
                openFirstLaunchOffer(tour);
            }, OFFER_DELAY_MS);
        });
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [offerRequested]);

    return <TourPlayer />;
};
