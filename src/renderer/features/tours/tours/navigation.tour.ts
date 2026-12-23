import type { Tour } from '../tour-types';

const step = (id: string) => ({
    bodyKey: `mubox.tours.navigation.steps.${id}.body`,
    id,
    titleKey: `mubox.tours.navigation.steps.${id}.title`,
});

export const navigationTour: Tour = {
    id: 'navigation',
    kind: 'first-launch',
    steps: [
        { ...step('library'), placement: 'right', target: ['nav-library', 'nav-sidebar'] },
        { ...step('downloader'), placement: 'right', target: ['nav-downloader', 'nav-mubox'] },
        {
            ...step('playlists'),
            placement: 'right',
            sample: {
                filledSelector: '[data-tour-filled="playlists"]',
                icon: 'playlist',
                items: [
                    {
                        subtitleKey: 'mubox.tours.sample.playlistOneCount',
                        titleKey: 'mubox.tours.sample.playlistOne',
                    },
                    {
                        subtitleKey: 'mubox.tours.sample.playlistTwoCount',
                        titleKey: 'mubox.tours.sample.playlistTwo',
                    },
                ],
            },
            target: ['nav-playlists'],
        },
        { ...step('history'), placement: 'bottom', target: ['nav-history'] },
        { ...step('search'), placement: 'bottom', target: ['nav-search'] },
        {
            ...step('player'),
            placement: 'top',
            sample: {
                filledSelector: '[data-tour-filled="player"]',
                icon: 'itemSong',
                items: [
                    {
                        subtitleKey: 'mubox.tours.sample.songArtist',
                        titleKey: 'mubox.tours.sample.songTitle',
                    },
                ],
            },
            target: ['nav-player-bar'],
        },
        { ...step('menu'), placement: 'bottom', target: ['nav-app-menu'] },
    ],
    titleKey: 'mubox.tours.navigation.title',
    version: 1,
};
