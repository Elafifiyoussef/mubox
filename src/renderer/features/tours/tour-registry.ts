import type { Tour } from '/@/renderer/features/tours/tour-types';

import { navigationTour } from '/@/renderer/features/tours/tours/navigation.tour';

/** Every tour, in the order the Help menu lists them. A new tour is one file here and one line below. */
export const tours: Tour[] = [navigationTour];

export const getTour = (id: string) => tours.find((tour) => tour.id === id);

export const firstLaunchTour = () => tours.find((tour) => tour.kind === 'first-launch');
