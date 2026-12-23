import { useEffect } from 'react';

import { openFirstLaunchOffer } from '/@/renderer/features/tours/components/first-launch-offer';
import { TourPlayer } from '/@/renderer/features/tours/components/tour-player';
import { useTourStore } from '/@/renderer/features/tours/store/tour.store';
import { shouldOfferFirstLaunch } from '/@/renderer/features/tours/tour-logic';
import { firstLaunchTour } from '/@/renderer/features/tours/tour-registry';

// lets the window finish drawing before the popup shows
const OFFER_DELAY_MS = 800;

let offerOpen = false;

export const TourRoot = () => {
    const offerRequested = useTourStore((state) => state.offerRequested);

    useEffect(() => {
        const tour = firstLaunchTour();
        if (!tour || offerOpen) return;
        const timer = setTimeout(() => {
            const state = useTourStore.getState();
            if (offerOpen || !shouldOfferFirstLaunch(state, tour, Boolean(state.run))) return;
            offerOpen = true;
            openFirstLaunchOffer(tour, () => {
                offerOpen = false;
            });
        }, OFFER_DELAY_MS);
        return () => clearTimeout(timer);
    }, [offerRequested]);

    return <TourPlayer />;
};
