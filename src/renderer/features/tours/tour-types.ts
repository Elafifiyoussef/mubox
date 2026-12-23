import type { AppIconSelection } from '/@/shared/components/icon/icon';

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

export interface TourSample {
    /** When this selector matches, the screen already has real content and the sample is hidden. */
    filledSelector?: string;
    icon: AppIconSelection;
    items: TourSampleItem[];
}

export interface TourSampleItem {
    subtitleKey: string;
    titleKey: string;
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
    placement: TourPlacement;
    sample?: TourSample;
    /** data-tour anchors, tried in order; the first one on screen is highlighted. */
    target: string[];
    titleKey: string;
}
