export interface Tour {
    id: string;
    /** first-launch: offered by a popup once. feature: starts on the first visit to `screen`. */
    kind: 'feature' | 'first-launch';
    screen?: string;
    steps: TourStep[];
    titleKey: string;
    /** Raise it when the steps change enough that people should see the tour again. */
    version: number;
}

export type TourPlacement = 'bottom' | 'left' | 'right' | 'top';

export interface TourProgress {
    lastStep: number;
    status: TourStatus;
    version: number;
}

export interface TourRun {
    index: number;
    missing: number[];
    tourId: string;
}

export interface TourSavedState {
    autoOffer: boolean;
    offerRequested: boolean;
    progress: Record<string, TourProgress>;
}

export type TourStatus = 'dismissed' | 'finished' | 'skipped' | 'started';

export interface TourStep {
    bodyKey: string;
    id: string;
    /** Its own label for the Next button. */
    nextKey?: string;
    /** Next opens the Settings window, for the steps that follow; Back from there closes it. */
    opensSettings?: boolean;
    placement: TourPlacement;
    /** data-tour anchors, tried in order; the first one on screen is highlighted. */
    target: string[];
    titleKey: string;
}
