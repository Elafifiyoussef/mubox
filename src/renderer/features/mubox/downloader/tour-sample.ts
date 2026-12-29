import { Find, FindsResponse, Job, JobsResponse } from '/@/renderer/features/mubox/api/types';
import { CheckedItem } from '/@/renderer/features/mubox/downloader/types';
import { sampleSong } from '/@/renderer/features/mubox/health/samples/sample-data';

/**
 * The songs the Downloader shows while its tour runs, so every step has something to point at, also on an
 * empty first visit. They are Library Health's sample songs, so their covers are there too.
 */

const PLAYLIST = 'Night drive';

const NO_PAUSE = { backoff: 0, paused: false, paused_until: null, reason: null };

const seconds = () => Math.floor(Date.now() / 1000);

const entry = (id: string, position: number, owned = false) => {
    const { artist, seconds: duration, title } = sampleSong(id);
    return {
        artists: [artist],
        duration,
        id,
        in_library: owned,
        position,
        selected: false,
        title,
    };
};

export const TOUR_CHECKED: CheckedItem[] = [
    {
        entries: [
            entry('smp-first-1', 1),
            entry('smp-gravity', 2),
            entry('smp-abelia', 3),
            entry('smp-dogma', 4, true),
        ],
        error: null,
        kind: 'playlist',
        open: false,
        playlist_id: 'smp-playlist',
        raw: '',
        reversed: false,
        selected: true,
        status: 'ok',
        title: PLAYLIST,
        video_id: null,
    },
];

const job = (id: number, videoId: string, state: Job['state']): Job => ({
    created: seconds() - 60,
    error: null,
    id,
    playlist_id: 'smp-playlist',
    playlist_title: PLAYLIST,
    position: id,
    state,
    title: sampleSong(videoId).title,
    updated: seconds(),
    uploader: sampleSong(videoId).artist,
    video_id: videoId,
});

export const tourJobs = (): JobsResponse => ({
    counts: { done: 1, queued: 1, running: 1 },
    jobs: [
        job(1, 'smp-flower', 'done'),
        job(2, 'smp-sweety', 'running'),
        job(3, 'smp-aishigure', 'queued'),
    ],
    pause: NO_PAUSE,
});

export const tourFinds = (): FindsResponse => {
    const { artist, seconds: duration, title } = sampleSong('smp-wave');
    const find: Find = {
        artists: artist,
        created: seconds() - 60,
        duration,
        id: 1,
        job_id: null,
        note: null,
        position: 1,
        source_title: PLAYLIST,
        source_type: 'playlist',
        source_url: null,
        state: 'needs_check',
        title,
        updated: seconds(),
        video_id: 'smp-wave',
        yt_title: null,
    };
    return { counts: { needs_check: 1 }, finds: [find], pause: NO_PAUSE };
};
