import type { Tour } from '../tour-types';

const step = (id: string) => ({
    bodyKey: `mubox.tours.downloader.steps.${id}.body`,
    id,
    titleKey: `mubox.tours.downloader.steps.${id}.title`,
});

export const downloaderTour: Tour = {
    id: 'downloader',
    kind: 'feature',
    screen: '/mubox/download',
    steps: [
        { ...step('links'), placement: 'bottom', target: ['downloader-links'] },
        { ...step('files'), placement: 'bottom', target: ['downloader-files'] },
        { ...step('found'), placement: 'right', target: ['downloader-found'] },
        { ...step('download'), placement: 'top', target: ['downloader-download'] },
        { ...step('pick'), placement: 'right', target: ['downloader-pick'] },
        { ...step('progress'), placement: 'bottom', target: ['downloader-progress'] },
        { ...step('recent'), placement: 'bottom', target: ['downloader-tabs'] },
    ],
    titleKey: 'mubox.tours.downloader.title',
    version: 1,
};
