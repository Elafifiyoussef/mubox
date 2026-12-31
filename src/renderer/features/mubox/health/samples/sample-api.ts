import i18n from 'i18next';

import { tourFinds, tourJobs } from '/@/renderer/features/mubox/downloader/tour-sample';
import {
    SAMPLE_PREFIX,
    sampleAlbumsMissing,
    sampleArtistReleases,
    sampleArtists,
    sampleDuplicates,
    sampleHistory,
    sampleListening,
    sampleLocks,
    sampleMissing,
    sampleRepairs,
    sampleReview,
    sampleRunStarted,
    sampleSearchArtists,
    sampleSearchReleases,
    sampleSelfTest,
    sampleSettings,
    sampleSongCover,
    sampleSummary,
    sampleUploaders,
    tourHealth,
} from '/@/renderer/features/mubox/health/samples/sample-data';
import {
    isSampleMode,
    isTourSampleOnly,
    sampleScenario,
    useSampleModeStore,
} from '/@/renderer/features/mubox/health/samples/sample-mode';
import { isTourRunning } from '/@/renderer/features/tours/store/tour.store';

/**
 * In sample mode, the Library Health calls are answered here and never reach the backend. A change answers
 * as if it worked, and nothing is kept: the lists come back as they were the next time they are read.
 * A request about a sample song that this file doesn't answer is refused, so it can never touch a real file.
 */

export type SampleResult =
    { error: 'refused' | 'unreachable'; message: string } | { value: unknown };

/** Calls that are not Library Health screens: they go to the backend as usual. */
const PASS = [
    /^\/cleanup\/names$/,
    /^\/cleanup\/artists\/[^/]+\/biography$/,
    /^\/listening\/events$/,
];

const settingsChanges: Record<string, unknown> = {};
const songsApart = new Set<string>();
const missingAnswers = new Map<string, 'have' | 'hide'>();

const routes = (path: string, method: string, body: unknown, query: Record<string, unknown>) => {
    const scenario = sampleScenario();
    const all = query.all === 'true' || query.all === true;
    const get: Record<string, () => unknown> = {
        '/cleanup/albums/missing': () => sampleAlbumsMissing(scenario, missingAnswers),
        '/cleanup/artists': () => sampleArtists(scenario),
        '/cleanup/choices': () => ({ items: [] }),
        '/cleanup/duplicates': () => sampleDuplicates(scenario, songsApart),
        '/cleanup/history': () => sampleHistory(scenario, all),
        '/cleanup/locks': () => sampleLocks(scenario),
        '/cleanup/missing': () => sampleMissing(scenario),
        '/cleanup/repairs': () => sampleRepairs(scenario),
        '/cleanup/review': () => sampleReview(scenario),
        '/cleanup/search/artists': () => sampleSearchArtists(),
        '/cleanup/search/releases': () => sampleSearchReleases(),
        '/cleanup/settings': () => ({ ...sampleSettings(scenario), ...settingsChanges }),
        '/cleanup/status': () => sampleSummary(scenario).status,
        '/cleanup/summary': () => sampleSummary(scenario),
        '/cleanup/uploaders': () => sampleUploaders(scenario),
        '/listening/summary': () => sampleListening(),
    };
    if (method === 'GET' && isTourRunning('health') && tourHealth[path]) return tourHealth[path]();
    if (method === 'GET') {
        const artist = path.match(/^\/cleanup\/search\/artist\/([^/]+)\/releases$/);
        if (artist) return sampleArtistReleases(decodeURIComponent(artist[1]));
        return get[path]?.();
    }

    const changes = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    const ids = Array.isArray(changes.video_ids) ? changes.video_ids : [];
    const card = Number(path.match(/^\/cleanup\/review\/(\d+)\//)?.[1] ?? 0);
    const done = {
        blocked: [],
        conflicts: [],
        done: [{ field: 'title', video_id: 'smp-compass' }],
        failed: [],
    };

    // a run switches to the running state, Stop to the stopped one, so the run's states follow the buttons
    if (path === '/cleanup/run') {
        useSampleModeStore.getState().setScenario('running');
        return sampleRunStarted();
    }
    if (path === '/cleanup/stop') {
        useSampleModeStore.getState().setScenario('stopped');
        return { stopping: false };
    }
    if (path === '/cleanup/duplicates/not-duplicate/one') {
        if (changes.undo) songsApart.delete(String(changes.video_id));
        else songsApart.add(String(changes.video_id));
        return { ok: true };
    }
    if (path === '/cleanup/albums/missing/answer') {
        missingAnswers.set(String(changes.recording), changes.answer === 'have' ? 'have' : 'hide');
        return { ok: true };
    }
    if (path === '/cleanup/albums/missing/reset') {
        const count = missingAnswers.size;
        missingAnswers.clear();
        return { count, ok: true };
    }
    if (path === '/cleanup/settings') {
        Object.assign(
            settingsChanges,
            changes,
            'auto_apply' in changes ? { auto_apply_set: true } : {},
        );
        return { ...sampleSettings(scenario), ...settingsChanges };
    }
    if (path === '/cleanup/review/accept-all') {
        return {
            failed: [
                { error: 'cover', field: 'cover', source: 'coverart', video_id: 'smp-snowfall' },
                { error: 'The file is open in another app', video_id: 'smp-long' },
            ],
            songs: 12,
        };
    }
    if (/^\/cleanup\/review\/\d+\/accept$/.test(path)) {
        // the card with a cover link that never loads: the cover stays on its card
        return card === 110
            ? {
                  cover_error: { error: 'HTTP 404', host: null, source: 'coverart' },
                  failed_fields: ['cover'],
              }
            : {};
    }
    if (/^\/cleanup\/review\/\d+\/recheck$/.test(path)) {
        return { acoustid: [{ score: 96, state: 'matched' }], reviewed: card % 2, songs: 1 };
    }
    if (/^\/cleanup\/review\/\d+\/release$/.test(path)) {
        return { release: '灯台の手紙', track: 3 };
    }
    if (path === '/cleanup/undo') {
        if (changes.run_id && !changes.video_id) {
            return {
                blocked: [{ field: 'genre', reason: 'newer change', video_id: 'smp-compass' }],
                conflicts: [
                    {
                        before: 'hollow fox feat.ルナ',
                        field: 'artist',
                        now: 'hollow fox (feat. ルナ)',
                        video_id: 'smp-rain',
                        written: 'hollow fox',
                    },
                ],
                done: [
                    { field: 'title', video_id: 'smp-compass' },
                    { field: 'date', video_id: 'smp-compass' },
                ],
                failed: [{ error: 'Permission denied', video_id: 'smp-signal-1' }],
            };
        }
        return done;
    }
    if (path === '/cleanup/albums/join')
        return { locked: ids.slice(-1), run_id: 'sample-run-join', songs: ids.length };
    if (path === '/cleanup/repairs/apply')
        return { run_id: 'sample-run-repair', skipped: [], songs: 3 };
    if (path === '/cleanup/repairs/dismiss') return { dismissed: ids.length };
    if (path === '/cleanup/uploaders') return { looking_again: method === 'DELETE' ? 7 : 12 };
    if (path === '/cleanup/locks') return { added: 1 };
    if (path === '/cleanup/selftest') return sampleSelfTest();
    if (path === '/listening') return { deleted: 1834 };
    if (path.startsWith('/cleanup/')) return { ok: true, started: false, stopping: false };
    return undefined;
};

const mentionsSample = (path: string, body: unknown) =>
    path.includes(SAMPLE_PREFIX) ||
    (body !== undefined && JSON.stringify(body).includes(SAMPLE_PREFIX));

/**
 * The answer to a request in sample mode, or null when it goes to the backend. `path` may carry its own
 * query (`?all=true`).
 */
export const sampleAnswer = (
    rawPath: string,
    method: string,
    body: unknown,
    query: Record<string, unknown> = {},
): null | SampleResult => {
    if (method === 'GET' && isTourRunning('downloader')) {
        if (rawPath === '/jobs') return { value: tourJobs() };
        if (rawPath === '/finds') return { value: tourFinds() };
    }
    if (!isSampleMode() || (method !== 'GET' && isTourSampleOnly())) return null;
    const [path, search] = rawPath.split('?');
    const fullQuery = { ...Object.fromEntries(new URLSearchParams(search ?? '')), ...query };
    if (PASS.some((pattern) => pattern.test(path))) return null;

    const ours = path.startsWith('/cleanup') || path.startsWith('/listening');
    if (ours && sampleScenario() === 'unreachable' && method === 'GET') {
        return { error: 'unreachable', message: 'mubox is not reachable' };
    }
    if (ours) {
        const value = routes(path, method, body, fullQuery);
        if (value !== undefined) return { value };
    }
    // a cover chosen on a review card: taken, like the other choices
    if (
        method === 'PUT' &&
        path.startsWith(`/tracks/${SAMPLE_PREFIX}`) &&
        path.endsWith('/cover')
    ) {
        return { value: { ok: true } };
    }
    if (mentionsSample(path, body)) {
        return { error: 'refused', message: i18n.t('mubox.cleanup.samples.refused') };
    }
    return null;
};

/** A sample song's cover, as the file the backend would send. */
export const sampleBlob = (path: string): Blob | null => {
    if (!isSampleMode() && !isTourRunning('downloader')) return null;
    const cover = path.match(/^\/tracks\/([^/]+)\/cover$/);
    const id = cover ? decodeURIComponent(cover[1]) : null;
    if (id?.startsWith(SAMPLE_PREFIX)) {
        return new Blob([sampleSongCover(id)], { type: 'image/svg+xml' });
    }
    if (path === '/listening/export') {
        return new Blob(['time,event,song\n'], { type: 'text/csv' });
    }
    return null;
};
