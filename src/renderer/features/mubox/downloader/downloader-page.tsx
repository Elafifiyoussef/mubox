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
    useDownloaderStore,
} from '/@/renderer/features/mubox/downloader/downloader-state.store';
import { useDownloaderViewStore } from '/@/renderer/features/mubox/downloader/downloader-view.store';
import { LinkComposer } from '/@/renderer/features/mubox/downloader/link-composer';
import { CheckedItem, toCheckedItem } from '/@/renderer/features/mubox/downloader/types';
import { useAddFiles } from '/@/renderer/features/mubox/downloader/use-add-files';
import { useEta } from '/@/renderer/features/mubox/downloader/use-eta';
import { parseLink, rangeOf } from '/@/renderer/features/mubox/lib/links';
import { appendEntries } from '/@/renderer/features/mubox/lib/playlist-options';
import {
    batchCounts,
    buildFinds,
    buildSelection,
    countOf,
} from '/@/renderer/features/mubox/lib/queue';
import { SegmentedControl } from '/@/shared/components/segmented-control/segmented-control';
import { toast } from '/@/shared/components/toast/toast';

/**
 * How a check's results land: `new` replaces all results; `replace` puts them in one row's place (a video's
 * whole playlist); `append` adds the next part of a playlist to its row.
 */
type CheckMode =
    | { item: CheckedItem; kind: 'append' }
    | { item: CheckedItem; kind: 'replace' }
    | { kind: 'new'; quiet?: boolean };

/** The same row: the very item, or the same playlist (the row may have changed while it was read). */
const sameRow = (a: CheckedItem, b: CheckedItem) =>
    a === b || (a.kind === 'playlist' && b.kind === 'playlist' && a.playlist_id === b.playlist_id);

/**
 * The Downloader: paste links, find their songs, choose, Download, and watch the queue. The links, the results and
 * the picks are kept in the Downloader's store, so they are still there after a visit to another page; a search
 * started before leaving still lands in it.
 *
 * With nothing going on (no results, nothing waiting, failed or to check), the link box waits in the middle of the
 * page. A search, or anything in the queue, moves it to the top: it glides up and shrinks to one line, and the
 * results and the activity take the page under it. A click on it grows it again, at the top.
 */
export const DownloaderPage = () => {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const addFiles = useAddFiles();
    const { data: jobsData } = useQuery(muboxQueries.jobs());
    const { data: findsData } = useQuery(muboxQueries.finds());
    const { etaText } = useEta();

    const text = useDownloaderStore((state) => linksText(state.chips, state.rest));
    const checked = useDownloaderStore((state) => state.checked);
    const chips = useDownloaderStore((state) => state.chips);
    const checking = useDownloaderStore((state) => state.checking);
    const setChecked = useDownloaderStore((state) => state.setChecked);
    const setChecking = useDownloaderStore((state) => state.setChecking);
    const clearDownloader = useDownloaderStore((state) => state.clear);
    const setSince = useDownloaderStore((state) => state.setSince);

    const checkMutation = useCheckLinks();
    const downloadMutation = useDownload();
    const findsMutation = useAddFinds();

    const selection = useMemo(() => buildSelection(checked), [checked]);
    // Spotify songs have no YouTube id yet: they are found on YouTube Music first (ADR-0014)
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

    const runCheck = useCallback(
        (
            input: string,
            mode: CheckMode = { kind: 'new' },
            playlist?: CheckPlaylistOptions,
            links?: Record<string, CheckPlaylistOptions>,
        ) => {
            // text with no link in it is only told why (a toast): the box stays where it is, no spinner
            const quiet = mode.kind === 'new' && !!mode.quiet;
            if (!quiet) setChecking(true);
            // mutateAsync, not mutate: its answer still lands after the page was left
            void checkMutation
                .mutateAsync({ links, playlist, text: input })
                .then(
                    (data) => {
                        const all = data.items.map(toCheckedItem);
                        const items = all.filter((item) => item.status === 'ok');
                        const failed = all.filter((item) => item.status !== 'ok');

                        // how the check went is a toast: how many links are ready, or which could not be read
                        // and why (each reason once); the songs are the cards under the box
                        if (failed.length > 0) {
                            const reasons = [
                                ...new Set(failed.map((item) => item.error ?? item.status)),
                            ];
                            toast.error({
                                message:
                                    failed.length === 1 && all.length > 1
                                        ? `${failed[0].raw}: ${reasons[0]}`
                                        : reasons.join(' · '),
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

                        setChecked((current) => {
                            if (mode.kind === 'new') return items;
                            // a read that failed leaves the row it came from in place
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
                                    return {
                                        ...i,
                                        count: entries.filter((e) => !e.skip).length,
                                        entries,
                                        more: next.more,
                                        total: next.total ?? i.total,
                                    };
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
        [checkMutation, refreshJobs, setChecked, setChecking, t],
    );

    // songs still waiting, failed or to check: the queue has something to show
    const open = useMemo(() => {
        const counts = batchCounts(jobsData?.jobs ?? [], findsData?.finds ?? []);
        return counts.waiting + counts.failed + counts.toCheck;
    }, [findsData, jobsData]);
    // a batch that is over stays on the page (its finished songs and its ring) until Clear finished
    const since = useDownloaderStore((state) => state.since);
    const cleared = useDownloaderStore((state) => state.cleared);
    const finished = useMemo(
        () => batchCounts(jobsData?.jobs ?? [], findsData?.finds ?? [], since, cleared).done,
        [cleared, findsData, jobsData, since],
    );
    const recentOpen = useDownloaderViewStore((state) => state.recentOpen);
    const setRecentOpen = useDownloaderViewStore((state) => state.setRecentOpen);
    const setView = useDownloaderViewStore((state) => state.setView);
    // Recently downloaded is shown under the box like the activity, so the box goes to the top for it too
    const docked = checked.length > 0 || checking || open > 0 || finished > 0 || recentOpen;
    // at the top, the box is one line until it is clicked
    const [expanded, setExpanded] = useState(false);
    const compact = docked && !expanded;

    // no gliding before the queue is known: a page opened with downloads going starts with the box at the top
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
        // the box moves up only for a search with at least one link mubox can read
        const hasLink = text.split(/\s+/).some((word) => parseLink(word) !== null);
        // each list's own part (its chip's From and Max), by its link as it is in the text
        const links: Record<string, CheckPlaylistOptions> = {};
        for (const chip of chips) {
            const range = isInvalidChip(chip) ? null : rangeOf(chip);
            if (range && !isInvalidChip(chip)) {
                links[chip.url] = { limit: range.limit, start: range.start };
            }
        }
        runCheck(text.trim(), { kind: 'new', quiet: !hasLink }, undefined, links);
        if (!hasLink) return;
        // the box goes to the top as one line; a click grows it again
        setExpanded(false);
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    };

    // a found song's ⋮ menu names its search result by index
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
        // a new batch starts here when nothing was going on: the ring counts from now
        if (open === 0) setSince(Date.now() / 1000);
        // the songs about to start are shown, whatever Activity's filter was, and Activity is the tab open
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
            {/*
              One column, in the page's flow: the link box between two spaces, the tabs, then the open page. With
              nothing open the spaces share the height, so the box sits in the middle and the tabs at the bottom;
              opening a page grows it up from the bottom while the spaces close, which pushes the box to the top in
              the same motion. A box that grows (clicked) pushes the tabs and the page down.
            */}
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
                <SegmentedControl
                    className={styles.tabs}
                    data={[
                        { label: t('mubox.downloader.activity.title'), value: 'activity' },
                        { label: t('mubox.downloader.activity.recent'), value: 'recent' },
                    ]}
                    onChange={(value) => setRecentOpen(value === 'recent')}
                    size="md"
                    value={recentOpen ? 'recent' : 'activity'}
                />
                <div className={styles.panel}>
                    {docked && (
                        <div className={styles.layout}>
                            {recentOpen ? (
                                <RecentDownloads />
                            ) : (
                                // the found songs are cards (or rows) with the rest of the activity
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
