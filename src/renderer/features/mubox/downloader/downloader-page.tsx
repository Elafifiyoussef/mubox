import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FocusEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './downloader.module.css';

import { isLocalApp } from '/@/renderer/features/local-library/is-local-app';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import {
    muboxKeys,
    muboxQueries,
    useAddFinds,
    useCheckLinks,
    useDownload,
} from '/@/renderer/features/mubox/api/mubox-api';
import { CheckPlaylistOptions } from '/@/renderer/features/mubox/api/types';
import {
    ActivityPanel,
    FoundActions,
    RecentDownloads,
} from '/@/renderer/features/mubox/downloader/activity-panel';
import {
    isInvalidChip,
    linksText,
    useCheckedItems,
    useDownloaderStore,
} from '/@/renderer/features/mubox/downloader/downloader-state.store';
import { DownloaderTabs } from '/@/renderer/features/mubox/downloader/downloader-tabs';
import { useDownloaderViewStore } from '/@/renderer/features/mubox/downloader/downloader-view.store';
import { LinkComposer } from '/@/renderer/features/mubox/downloader/link-composer';
import { CheckedItem, toCheckedItem } from '/@/renderer/features/mubox/downloader/types';
import { useAddFiles } from '/@/renderer/features/mubox/downloader/use-add-files';
import { useEta } from '/@/renderer/features/mubox/downloader/use-eta';
import { linkError, startPicksAfterMore } from '/@/renderer/features/mubox/lib/activity-items';
import { linkKind, parseLink, rangeOf } from '/@/renderer/features/mubox/lib/links';
import { appendEntries } from '/@/renderer/features/mubox/lib/playlist-options';
import {
    batchCounts,
    buildFinds,
    buildSelection,
    countOf,
} from '/@/renderer/features/mubox/lib/queue';
import { useFeatureTour, useTourStep } from '/@/renderer/features/tours/hooks/use-feature-tour';
import { toast } from '/@/shared/components/toast/toast';

const FAILED_LINES = 3;

const shortId = (raw: string) => {
    const id = parseLink(raw)?.id ?? raw;
    return id.length > 8 ? `${id.slice(0, 6)}…` : id;
};

/**
 * `new` replaces all results; `replace` puts them in one row's place (a video's whole playlist); `append` adds the next
 * part of a playlist to its row.
 */
type CheckMode =
    | { item: CheckedItem; kind: 'append' }
    | { item: CheckedItem; kind: 'replace' }
    | { kind: 'new'; quiet?: boolean };

/** The row may have changed while it was read. */
const sameRow = (a: CheckedItem, b: CheckedItem) =>
    a === b || (a.kind === 'playlist' && b.kind === 'playlist' && a.playlist_id === b.playlist_id);

export const DownloaderPage = () => {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const addFiles = useAddFiles();
    const { data: jobsData } = useQuery(muboxQueries.jobs());
    const { data: findsData } = useQuery(muboxQueries.finds());
    const { etaText } = useEta();
    useFeatureTour('downloader');
    const tourStep = useTourStep('downloader');
    const touring = tourStep !== undefined;

    const text = useDownloaderStore((state) => linksText(state.chips, state.rest));
    const checked = useCheckedItems();
    const chips = useDownloaderStore((state) => state.chips);
    const checking = useDownloaderStore((state) => state.checking);
    const setChecked = useDownloaderStore((state) => state.setChecked);
    const setChecking = useDownloaderStore((state) => state.setChecking);
    const setLinkErrors = useDownloaderStore((state) => state.setLinkErrors);
    const clearDownloader = useDownloaderStore((state) => state.clear);
    const setSince = useDownloaderStore((state) => state.setSince);

    const checkMutation = useCheckLinks();
    const downloadMutation = useDownload();
    const findsMutation = useAddFinds();

    const selection = useMemo(() => buildSelection(checked), [checked]);
    const finds = useMemo(() => buildFinds(checked), [checked]);
    const selectedCount = selection.length + finds.length;
    const waiting = jobsData ? countOf(jobsData.counts, 'queued', 'running') : 0;

    const downloadEta = etaText(selectedCount);
    const downloadHint =
        selectedCount > 0 && downloadEta && waiting
            ? t('mubox.downloader.results.downloadHint', {
                  allEta: etaText(waiting + selectedCount),
                  eta: downloadEta,
                  waiting,
              })
            : '';

    const refreshJobs = useCallback(
        () => queryClient.invalidateQueries({ queryKey: muboxKeys.jobs() }),
        [queryClient],
    );

    const plain = useCallback(
        (item: CheckedItem) => {
            const link = parseLink(item.raw);
            const reason = linkError(item.error, link ? linkKind(link) : undefined);
            return reason
                ? t(`mubox.downloader.activity.failMessage.${reason}`)
                : (item.error ?? '');
        },
        [t],
    );

    const runCheck = useCallback(
        (
            input: string,
            mode: CheckMode = { kind: 'new' },
            playlist?: CheckPlaylistOptions,
            links?: Record<string, CheckPlaylistOptions>,
        ) => {
            const quiet = mode.kind === 'new' && !!mode.quiet;
            if (!quiet) setChecking(true);
            // mutateAsync, so the answer still lands after the page was left.
            void checkMutation
                .mutateAsync({ links, playlist, text: input })
                .then(
                    (data) => {
                        const all = data.items.map(toCheckedItem);
                        const items = all.filter((item) => item.status === 'ok');
                        const failed = all.filter((item) => item.status !== 'ok');

                        setLinkErrors(
                            Object.fromEntries(failed.map((item) => [item.raw, plain(item)])),
                        );
                        if (failed.length > 0) {
                            const lines = failed
                                .slice(0, FAILED_LINES)
                                .map((item) => `${shortId(item.raw)}: ${plain(item)}`);
                            if (failed.length > FAILED_LINES) {
                                lines.push(
                                    t('mubox.downloader.check.andMore', {
                                        count: failed.length - FAILED_LINES,
                                    }),
                                );
                            }
                            toast.error({
                                message: lines.join('\n'),
                                title:
                                    items.length === 0
                                        ? t('mubox.downloader.check.noneRead', {
                                              count: failed.length,
                                          })
                                        : t('mubox.downloader.check.someNotRead', {
                                              failed: failed.length,
                                              total: all.length,
                                          }),
                            });
                        } else if (mode.kind === 'new' && items.length > 0) {
                            toast.success({
                                message: t('mubox.downloader.check.ready', {
                                    count: items.length,
                                }),
                            });
                        }
                        if (items.some((item) => item.maybe_more)) {
                            toast.warn({ message: t('mubox.downloader.spotify.maybeMore') });
                        }

                        setChecked((current) => {
                            if (mode.kind === 'new') return items;
                            if (items.length === 0) return current;
                            if (mode.kind === 'append') {
                                const [next] = items;
                                return current.map((i) => {
                                    if (!sameRow(i, mode.item)) return i;
                                    const entries = appendEntries(
                                        i.entries ?? [],
                                        next.entries ?? [],
                                        i,
                                    );
                                    return startPicksAfterMore(i, {
                                        ...i,
                                        count: entries.filter((e) => !e.skip).length,
                                        entries,
                                        more: next.more,
                                        total: next.total ?? i.total,
                                    });
                                });
                            }
                            return current.flatMap((i) => (sameRow(i, mode.item) ? items : [i]));
                        });
                        refreshJobs();
                    },
                    (error) =>
                        toast.error({
                            message: getMuboxErrorMessage(error),
                            title: t('mubox.downloader.check.failed'),
                        }),
                )
                .finally(() => setChecking(false));
        },
        [checkMutation, plain, refreshJobs, setChecked, setChecking, setLinkErrors, t],
    );

    const open = useMemo(() => {
        const counts = batchCounts(jobsData?.jobs ?? [], findsData?.finds ?? []);
        return counts.waiting + counts.failed + counts.toCheck;
    }, [findsData, jobsData]);
    const since = useDownloaderStore((state) => state.since);
    const cleared = useDownloaderStore((state) => state.cleared);
    const finished = useMemo(
        () => batchCounts(jobsData?.jobs ?? [], findsData?.finds ?? [], since, cleared).done,
        [cleared, findsData, jobsData, since],
    );
    const recentOpen = useDownloaderViewStore((state) => state.recentOpen);
    const setRecentOpen = useDownloaderViewStore((state) => state.setRecentOpen);
    const setView = useDownloaderViewStore((state) => state.setView);
    // the tour shows its own songs in Activity: the queue is read again when it starts and when it ends
    useEffect(() => {
        if (!touring) return undefined;
        setRecentOpen(false);
        setView('activity', { statuses: [] });
        const read = () => {
            void queryClient.resetQueries({ queryKey: muboxKeys.jobs() });
            void queryClient.resetQueries({ queryKey: muboxKeys.finds() });
        };
        read();
        return read;
    }, [queryClient, setRecentOpen, setView, touring]);
    const docked = checked.length > 0 || checking || open > 0 || finished > 0 || recentOpen;
    const [expanded, setExpanded] = useState(false);
    // these steps are about the box's buttons, which the small box hides
    const showsButtons = tourStep === 'links' || tourStep === 'files';
    const compact = docked && !expanded && !showsButtons;

    // No glide before the queue is known: a page opened with downloads going starts with the box at the top.
    const known = jobsData !== undefined && findsData !== undefined;
    const [animate, setAnimate] = useState(false);
    useEffect(() => {
        if (!known) return undefined;
        const frame = window.requestAnimationFrame(() => setAnimate(true));
        return () => window.cancelAnimationFrame(frame);
    }, [known]);

    const collapse = (event: FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setExpanded(false);
    };

    const handleCheck = () => {
        if (!text.trim()) return;
        const hasLink = text.split(/\s+/).some((word) => parseLink(word) !== null);
        const links: Record<string, CheckPlaylistOptions> = {};
        for (const chip of chips) {
            const range = isInvalidChip(chip) ? null : rangeOf(chip);
            if (range && !isInvalidChip(chip)) {
                links[chip.url] = { limit: range.limit, start: range.start };
            }
        }
        runCheck(text.trim(), { kind: 'new', quiet: !hasLink }, undefined, links);
        if (!hasLink) return;
        setExpanded(false);
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    };

    // A found song's menu names its search result by index.
    const foundActions: FoundActions = {
        onLoadMore: (index) => {
            const item = checked[index];
            if (!item?.canonical) return;
            const last = Math.max(0, ...(item.entries ?? []).map((e) => e.position));
            runCheck(
                item.canonical,
                { item, kind: 'append' },
                { limit: item.limit, start: last + 1 },
            );
        },
        onWholePlaylist: (index) => {
            const item = checked[index];
            if (item?.playlist_url) runCheck(item.playlist_url, { item, kind: 'replace' });
        },
    };

    const handleDownload = async () => {
        if (!selectedCount) return;
        if (open === 0) setSince(Date.now() / 1000);
        setView('activity', { statuses: [] });
        setRecentOpen(false);
        try {
            const [data, found] = await Promise.all([
                selection.length ? downloadMutation.mutateAsync(selection) : null,
                finds.length ? findsMutation.mutateAsync(finds) : null,
            ]);

            const counts: Record<string, number> = {};
            for (const job of [...(data?.jobs ?? []), ...(found?.jobs ?? [])])
                counts[job.state] = (counts[job.state] ?? 0) + 1;
            const toFind = (found?.added ?? 0) + (found?.already ?? 0);

            const parts = [
                toFind && t('mubox.downloader.toast.toFind', { count: toFind }),
                counts.queued && t('mubox.downloader.toast.queued', { count: counts.queued }),
                counts.skipped && t('mubox.downloader.toast.skipped', { count: counts.skipped }),
                counts['over the limit'] &&
                    t('mubox.downloader.toast.overLimit', {
                        count: counts['over the limit'],
                    }),
                counts['already queued'] &&
                    t('mubox.downloader.toast.alreadyQueued', {
                        count: counts['already queued'],
                    }),
            ].filter(Boolean);

            toast.success({
                message: parts.join(', '),
                title: t('mubox.downloader.toast.title'),
            });
            clearDownloader();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        }
    };

    return (
        <div
            className={styles.page}
            data-dragging={addFiles.isDragging || undefined}
            {...(isLocalApp ? addFiles.dropProps : {})}
        >
            <div
                className={styles.stage}
                data-animate={animate || undefined}
                data-open={docked || undefined}
            >
                <div aria-hidden="true" className={styles.space} />
                <div
                    className={styles.dock}
                    data-animate={animate || undefined}
                    data-checking={checking || undefined}
                    data-compact={compact || undefined}
                    data-known={known || undefined}
                    onBlur={collapse}
                    onFocus={() => setExpanded(true)}
                >
                    <LinkComposer
                        addFiles={
                            isLocalApp
                                ? { isAdding: addFiles.isAdding, onAdd: addFiles.choose }
                                : undefined
                        }
                        isChecking={checking}
                        onCheck={handleCheck}
                    />
                </div>
                <div aria-hidden="true" className={styles.space} />
                <div className={styles.tabs} data-tour="downloader-tabs">
                    <DownloaderTabs />
                </div>
                <div className={styles.panel}>
                    {docked && (
                        <div className={styles.layout}>
                            {recentOpen ? (
                                <RecentDownloads />
                            ) : (
                                <ActivityPanel
                                    download={{
                                        count: selectedCount,
                                        hint: downloadHint || downloadEta,
                                        loading:
                                            downloadMutation.isPending || findsMutation.isPending,
                                        onDownload: () => void handleDownload(),
                                    }}
                                    foundActions={foundActions}
                                />
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
