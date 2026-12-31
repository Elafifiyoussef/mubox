import type { Tour } from '../tour-types';

const step = (id: string) => ({
    bodyKey: `mubox.tours.health.steps.${id}.body`,
    id,
    titleKey: `mubox.tours.health.steps.${id}.title`,
});

/** Library Health opens the tab a step is about: see TOUR_SECTIONS in health-page.tsx. */
export const healthTour: Tour = {
    id: 'health',
    kind: 'feature',
    screen: '/mubox/health',
    steps: [
        { ...step('run'), placement: 'top', target: ['health-run'] },
        { ...step('review'), placement: 'right', target: ['health-card'] },
        { ...step('acceptAll'), placement: 'top', target: ['health-accept-all'] },
        { ...step('tabs'), placement: 'bottom', target: ['health-tabs'] },
        { ...step('history'), placement: 'bottom', target: ['health-history'] },
        { ...step('locked'), placement: 'bottom', target: ['health-lock'] },
        {
            ...step('keys'),
            nextKey: 'mubox.tours.health.openSettings',
            opensSettings: true,
            placement: 'top',
            target: ['health-run'],
        },
        { ...step('appKey'), placement: 'bottom', target: ['settings-acoustid-key'] },
        { ...step('userKey'), placement: 'bottom', target: ['settings-acoustid-user-key'] },
    ],
    titleKey: 'mubox.tours.health.title',
    version: 1,
};
