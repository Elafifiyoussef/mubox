import { closeModal, openModal } from '@mantine/modals';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyboardEvent, MouseEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconType } from 'react-icons';
import {
    LuCircleHelp,
    LuCopy,
    LuHistory,
    LuListChecks,
    LuLock,
    LuUpload,
    LuUserPen,
    LuWrench,
} from 'react-icons/lu';
import { useSearchParams } from 'react-router';

import styles from './health.module.css';

import {
    acceptAllReview,
    cleanupKeys,
    cleanupQueries,
    CleanupSummary,
    startCleanupRun,
    stopCleanupRun,
    useInvalidateCleanup,
} from '/@/renderer/features/mubox/api/cleanup-api';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { MuboxPage } from '/@/renderer/features/mubox/components/mubox-page';
import { ArtistsSection } from '/@/renderer/features/mubox/health/artists-section';
import {
    DuplicatesSection,
    HistorySection,
    LockedSection,
} from '/@/renderer/features/mubox/health/lists';
import { OpenLockContext } from '/@/renderer/features/mubox/health/lock-button';
import { MissingSection } from '/@/renderer/features/mubox/health/missing-section';
import { RepairSection } from '/@/renderer/features/mubox/health/repair-section';
import { ReviewSection } from '/@/renderer/features/mubox/health/review-section';
import {
    describeRun,
    downSources,
    RunStatus,
} from '/@/renderer/features/mubox/health/run-progress';
import { SampleBar } from '/@/renderer/features/mubox/health/samples/sample-bar';
import { TabBar } from '/@/renderer/features/mubox/health/tab-row';
import { UploadersSection } from '/@/renderer/features/mubox/health/uploaders-section';
import { useMuboxAccess } from '/@/renderer/features/mubox/hooks/use-mubox-access';
import { useScrollFit } from '/@/renderer/features/mubox/hooks/use-scroll-fit';
import { useFeatureTour, useTourStep } from '/@/renderer/features/tours/hooks/use-feature-tour';
import { Button } from '/@/shared/components/button/button';
import { Icon } from '/@/shared/components/icon/icon';
import { ConfirmModal } from '/@/shared/components/modal/modal';
import { Text } from '/@/shared/components/text/text';
import { toast } from '/@/shared/components/toast/toast';

/** While a run goes, the two largest lists (review and history) are read again at most this often. */
const LARGE_READ_EVERY_MS = 10_000;
const ACCEPT_ALL_MODAL = 'cleanup-accept-all';
const SUMMARY_RUNNING_MS = 2000;
const SUMMARY_IDLE_MS = 20_000;

type Section =
    'artists' | 'duplicates' | 'history' | 'locked' | 'missing' | 'repair' | 'review' | 'uploaders';

const SECTIONS: Section[] = [
    'review',
    'repair',
    'duplicates',
    'missing',
    'artists',
    'uploaders',
    'history',
    'locked',
];

const SECTION_ICONS: Record<Section, IconType> = {
    artists: LuUserPen,
    duplicates: LuCopy,
    history: LuHistory,
    locked: LuLock,
    missing: LuCircleHelp,
    repair: LuWrench,
    review: LuListChecks,
    uploaders: LuUpload,
};

/** The tab each step of the tour is about; the other steps show To review. */
const TOUR_SECTIONS: Record<string, Section | undefined> = {
    history: 'history',
    locked: 'locked',
};

/**
 * Library Health (mubox 2.0): what the cleanup found and could not decide alone. A summary, the run with
 * its progress, and one section at a time: review cards, duplicates, missing info, history with undo, and
 * everything locked.
 */
export const HealthPage = () => {
    const { t } = useTranslation();
    const { isAdmin } = useMuboxAccess();
    const invalidate = useInvalidateCleanup();
    // the tab is kept in the address, so Back from a song or album opens the tab it was left on
    const [searchParams, setSearchParams] = useSearchParams();
    const picked = SECTIONS.find((s) => s === searchParams.get('tab')) ?? 'review';
    const setSection = useCallback(
        (next: Section) => setSearchParams({ tab: next }, { replace: true }),
        [setSearchParams],
    );
    useFeatureTour('health', isAdmin);
    const tourStep = useTourStep('health');
    const touring = tourStep !== undefined;
    const section = tourStep ? (TOUR_SECTIONS[tourStep] ?? 'review') : picked;
    const [lockFocus, setLockFocus] = useState<null | string>(null);
    const openLock = useCallback(
        (videoId: string) => {
            setLockFocus(videoId);
            setSection('locked');
        },
        [setSection],
    );
    const [busy, setBusy] = useState(false);
    // also a run this page did not start (the daily one) shows within a few seconds
    const summary = useQuery({
        ...cleanupQueries.summary(),
        enabled: isAdmin,
        refetchInterval: (query) =>
            query.state.data?.status.running ? SUMMARY_RUNNING_MS : SUMMARY_IDLE_MS,
        refetchOnMount: 'always',
    });
    const queryClient = useQueryClient();
    // the tour shows the sample songs: every list is read again when it starts and when it ends
    useEffect(() => {
        if (!touring) return undefined;
        const read = () => void queryClient.resetQueries({ queryKey: cleanupKeys.all() });
        read();
        return read;
    }, [queryClient, touring]);
    const status = summary.data?.status;
    const run = status?.run;
    const running = !!status?.running;
    const [stopAsked, setStopAsked] = useState(false);
    const stopping = running && (stopAsked || !!status?.stopping);
    useEffect(() => {
        if (!running) setStopAsked(false);
    }, [running]);

    // when a run ends, everything on the page may have changed, and a toast says how it went (also for a
    // run started here that ended before the page saw it running), with one more for each source that did
    // not answer and was skipped
    const wasRunning = useRef(running);
    const startedHere = useRef<null | string>(null);
    useEffect(() => {
        const ended = !running && run && run.state !== 'running';
        if (ended && (wasRunning.current || startedHere.current === run.id)) {
            invalidate();
            const { failed, text } = describeRun(run);
            if (failed) toast.error({ message: text });
            else if (run.state === 'stopped') toast.info({ message: text });
            else toast.success({ message: text });
            for (const source of downSources(run)) {
                toast.info({ message: t('mubox.cleanup.sourcePaused', { source }) });
            }
            startedHere.current = null;
        }
        wasRunning.current = running;
    }, [running, run, invalidate, t]);

    const act = async (task: () => Promise<unknown>, done?: string) => {
        setBusy(true);
        try {
            await task();
            if (done) toast.success({ message: done });
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(false);
            invalidate();
        }
    };

    const startRun = (all: boolean) =>
        act(async () => {
            const started = await startCleanupRun(all);
            startedHere.current = started.id;
            queryClient.setQueryData(
                cleanupKeys.summary(),
                (old: CleanupSummary | undefined) =>
                    old && { ...old, status: { ...old.status, run: started, running: true } },
            );
        }, t('mubox.cleanup.runStarted'));

    const stopRun = () => {
        setStopAsked(true);
        act(stopCleanupRun);
    };

    const [accepting, setAccepting] = useState(false);
    const applyAll = async () => {
        setAccepting(true);
        try {
            const result = await acceptAllReview();
            const covers = result.failed.filter((f) => f.field === 'cover');
            const songs = result.failed.filter((f) => f.field !== 'cover');
            if (result.songs || !result.failed.length) {
                toast.info({
                    message: result.songs
                        ? t('mubox.cleanup.acceptAllDone', { count: result.songs })
                        : result.same
                          ? t('mubox.cleanup.acceptAllSame')
                          : t('mubox.cleanup.acceptAllNone'),
                });
            }
            if (covers.length) {
                toast.warn({
                    message: t('mubox.cleanup.acceptAllCovers', { count: covers.length }),
                });
            }
            if (songs.length) {
                toast.error({
                    message: t('mubox.cleanup.acceptAllFailed', {
                        count: songs.length,
                        error: songs[0].error,
                    }),
                });
            }
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setAccepting(false);
            invalidate();
        }
    };
    const acceptAll = () =>
        openModal({
            children: (
                <ConfirmModal
                    labels={{ confirm: t('mubox.cleanup.acceptAllApply') }}
                    onCancel={() => closeModal(ACCEPT_ALL_MODAL)}
                    onConfirm={() => {
                        closeModal(ACCEPT_ALL_MODAL);
                        applyAll();
                    }}
                >
                    <Text>{t('mubox.cleanup.acceptAllAsk')}</Text>
                </ConfirmModal>
            ),
            modalId: ACCEPT_ALL_MODAL,
            title: t('mubox.cleanup.acceptAll'),
        });

    // the lists are read once; while a run adds cards (or anything else changes the counts), read them again,
    // so a tab never says 1 while its list is still the old empty one
    const countsKey = [
        summary.data?.review,
        summary.data?.albums,
        summary.data?.duplicates,
        summary.data?.missing,
        summary.data?.locked,
        summary.data?.artists,
        summary.data?.repairs,
    ].join('/');
    useEffect(() => {
        for (const key of [
            cleanupKeys.duplicates(),
            cleanupKeys.missing(),
            cleanupKeys.locks(),
            cleanupKeys.artists(),
            cleanupKeys.repairs(),
            cleanupKeys.uploaders(),
            cleanupKeys.albumMissing(),
        ]) {
            queryClient.invalidateQueries({ queryKey: key });
        }
    }, [countsKey, queryClient, running]);

    // the run's circle counts its songs from the review and the history, so what the run changed reads them again too
    const applied = run?.applied;
    // the second click of a double-click would hit whatever slid under the mouse: it is ignored
    const lastClick = useRef({ at: 0, x: 0, y: 0 });
    const ignoreSecondClick = (event: MouseEvent) => {
        if (event.detail === 0) return;
        if (!(event.target as HTMLElement).closest('button, [role="button"]')) return;
        const { at, x, y } = lastClick.current;
        const now = Date.now();
        if (now - at < 400 && Math.hypot(event.clientX - x, event.clientY - y) < 12) {
            event.preventDefault();
            event.stopPropagation();
            return;
        }
        lastClick.current = { at: now, x: event.clientX, y: event.clientY };
    };
    // Space is the app's play key: on this page's buttons, tabs and cards it presses them instead
    const keepKeysHere = (event: KeyboardEvent) => {
        if (event.key !== ' ' && event.key !== 'Enter') return;
        const target = event.target as HTMLElement;
        if (target.closest('button, a, [role="button"], [role="tab"], [role="menuitem"]')) {
            event.stopPropagation();
        }
    };
    const scrollFit = useScrollFit();
    const lastLargeRead = useRef(0);
    useEffect(() => {
        const read = () => {
            lastLargeRead.current = Date.now();
            queryClient.invalidateQueries({ queryKey: cleanupKeys.review() });
            queryClient.invalidateQueries({ queryKey: cleanupKeys.history() });
        };
        const wait = running ? lastLargeRead.current + LARGE_READ_EVERY_MS - Date.now() : 0;
        if (wait <= 0) {
            read();
            return undefined;
        }
        const timer = setTimeout(read, wait);
        return () => clearTimeout(timer);
    }, [applied, countsKey, queryClient, running]);

    const counts: Record<Section, number | undefined> = {
        artists: summary.data?.artists,
        duplicates: summary.data?.duplicates,
        history: undefined,
        locked: summary.data?.locked,
        missing: summary.data?.missing,
        repair: summary.data?.repairs,
        review: summary.data ? summary.data.review + summary.data.albums : undefined,
        uploaders: undefined,
    };
    // Repair shows only while songs wait for it (or while it is open)
    const shownSections = SECTIONS.filter(
        (s) => s !== 'repair' || (counts.repair ?? 0) > 0 || section === 'repair',
    );

    return (
        <div className={styles.clickGuard} onKeyDown={keepKeysHere}>
            <MuboxPage
                adminOnly
                count={summary.data?.attention}
                filterBar={
                    <>
                        <SampleBar />
                        <TabBar
                            data={shownSections.map((s) => {
                                const count = counts[s];
                                const label = t(`mubox.cleanup.sections.${s}`);
                                return {
                                    count,
                                    icon: SECTION_ICONS[s],
                                    label: count !== undefined ? `${label} (${count})` : label,
                                    value: s,
                                };
                            })}
                            data-tour="health-tabs"
                            onChange={(value) => {
                                setLockFocus(null);
                                setSection(value as Section);
                            }}
                            value={section}
                        />
                    </>
                }
                footer={
                    <div className={styles.pageFoot}>
                        {(summary.data?.review ?? 0) > 0 && (
                            <Button
                                className={styles.footButton}
                                data-tour="health-accept-all"
                                disabled={busy || accepting}
                                loading={accepting}
                                onClick={acceptAll}
                                size="compact-sm"
                                variant="subtle"
                            >
                                {t('mubox.cleanup.acceptAll')}
                            </Button>
                        )}
                        <Button
                            className={styles.footButton}
                            disabled={busy || running || !summary.data}
                            onClick={() => startRun(true)}
                            size="compact-sm"
                            tooltip={{ label: t('mubox.cleanup.runAllHelp') }}
                            variant="subtle"
                        >
                            {t('mubox.cleanup.runAll')}
                        </Button>
                        <div className={styles.footEnd}>
                            {running && (
                                <Button
                                    className={styles.footButton}
                                    disabled={busy || stopping}
                                    leftSection={<Icon icon="mediaStop" />}
                                    onClick={stopRun}
                                    variant="default"
                                >
                                    {stopping
                                        ? t('mubox.cleanup.stopping')
                                        : t('mubox.cleanup.stop')}
                                </Button>
                            )}
                            <Button
                                className={styles.footButton}
                                data-tour="health-run"
                                disabled={busy || running || !summary.data}
                                leftSection={<Icon icon="refresh" />}
                                loading={running}
                                onClick={() => startRun(false)}
                                variant="filled"
                            >
                                {t('mubox.cleanup.run')}
                            </Button>
                        </div>
                    </div>
                }
                headerActions={
                    run &&
                    (running || run.state !== 'running') && (
                        <RunStatus className={styles.runStatus} run={run} />
                    )
                }
                scrollKey={section}
                title={t('mubox.pages.health.title')}
            >
                <OpenLockContext.Provider value={openLock}>
                    <div
                        className={styles.clickGuard}
                        onClickCapture={ignoreSecondClick}
                        ref={scrollFit}
                    >
                        {section === 'review' && <ReviewSection />}
                        {section === 'repair' && <RepairSection />}
                        {section === 'uploaders' && <UploadersSection />}
                        {section === 'duplicates' && <DuplicatesSection />}
                        {section === 'missing' && <MissingSection />}
                        {section === 'artists' && <ArtistsSection />}
                        {section === 'history' && <HistorySection />}
                        {section === 'locked' && <LockedSection focus={lockFocus} />}
                    </div>
                </OpenLockContext.Provider>
            </MuboxPage>
        </div>
    );
};
