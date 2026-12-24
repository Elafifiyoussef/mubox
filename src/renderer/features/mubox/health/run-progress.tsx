import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import i18n from 'i18next';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './health.module.css';

import { cleanupQueries, CleanupRun } from '/@/renderer/features/mubox/api/cleanup-api';
import { formatDate, sourceLabel } from '/@/renderer/features/mubox/health/format';
import {
    ringArcs,
    RUN_PARTS,
    RunPart,
    RunPartCounts,
    runParts,
} from '/@/renderer/features/mubox/lib/run-parts';
import { Progress } from '/@/shared/components/progress/progress';
import { Text } from '/@/shared/components/text/text';
import { Tooltip } from '/@/shared/components/tooltip/tooltip';

interface RunProgressProps {
    /** The song or artist being looked at now. */
    current?: null | string;
    done: number;
    total: number;
}

/** A run's progress: "3 / 9" and what it is on now, the percentage at the right, the bar below. */
export const RunProgress = ({ current, done, total }: RunProgressProps) => {
    const percent = total > 0 ? Math.round((100 * done) / total) : 0;
    return (
        <div aria-live="polite" className={styles.progress}>
            <div className={styles.progressHead}>
                <span className={styles.progressCount}>
                    {done} / {total}
                </span>
                {current && (
                    <span className={styles.progressLabel} title={current}>
                        {current}
                    </span>
                )}
                <span className={styles.progressPercent}>{percent}%</span>
            </div>
            <Progress
                aria-label={`${done} / ${total}`}
                color="var(--theme-colors-primary)"
                size="md"
                value={percent}
            />
        </div>
    );
};

/** The sources that were down during a run (it saved them in its note), by their names. */
export const downSources = (run: CleanupRun): string[] => {
    const note = run.note && typeof run.note === 'object' ? run.note : null;
    const sources = (note?.sources ?? {}) as Record<string, { down?: boolean }>;
    return Object.entries(sources)
        .filter(([, source]) => source.down)
        .map(([name]) => sourceLabel(name));
};

/** Songs a source that was down couldn't answer for: the next run looks at them again. */
const retryCount = (run: CleanupRun) => {
    const retry = run.note && typeof run.note === 'object' ? run.note.retry : null;
    return typeof retry === 'number' ? retry : 0;
};

/** The files the run could not read, as it noted them: a few names, and how many there were. */
export const unreadableFiles = (run: CleanupRun): { count: number; names: string[] } => {
    const note = run.note && typeof run.note === 'object' ? run.note : null;
    const names = Array.isArray(note?.unreadable) ? (note.unreadable as string[]) : [];
    const count = typeof note?.unreadable_count === 'number' ? note.unreadable_count : names.length;
    return { count, names };
};

const unreadableText = (run: CleanupRun) => {
    const { count } = unreadableFiles(run);
    return count ? i18n.t('mubox.cleanup.lastRun.unreadable', { count }) : null;
};

/** Why a failed run failed, as it noted it. */
const runError = (run: CleanupRun) =>
    typeof run.note === 'string' ? run.note.replace(/^failed:\s*/, '') : '';

const retryText = (run: CleanupRun) => {
    const count = retryCount(run);
    if (!count) return null;
    return i18n.t('mubox.cleanup.lastRun.sourcesDown', {
        count,
        sources: downSources(run).join(', '),
    });
};

/** What the last run came to, in one line: how it ended, what it did, and the error when it failed. */
export const describeRun = (run: CleanupRun): { failed: boolean; text: string } => {
    const date = formatDate(run.finished ?? run.started);
    if (run.state === 'failed') {
        const error = runError(run);
        return {
            failed: true,
            text: error
                ? i18n.t('mubox.cleanup.lastRun.failed', { date, error })
                : i18n.t('mubox.cleanup.lastRun.failedNoDetail', { date }),
        };
    }
    const unreadable = unreadableText(run);
    if (run.state === 'stopped') {
        const text = i18n.t('mubox.cleanup.lastRun.stopped', { done: run.done, total: run.total });
        return { failed: false, text: unreadable ? `${text} ${unreadable}` : text };
    }
    if (!run.total) {
        const text = i18n.t('mubox.cleanup.lastRun.nothing', { date });
        return { failed: false, text: unreadable ? `${text} ${unreadable}` : text };
    }
    const text = i18n.t('mubox.cleanup.lastRun.done', {
        applied: run.applied,
        date,
        done: run.done,
        reviewed: run.reviewed,
    });
    const parts = [text];
    if (run.errors) parts.push(i18n.t('mubox.cleanup.lastRun.errors', { errors: run.errors }));
    const retry = retryText(run);
    if (retry) parts.push(retry);
    if (unreadable) parts.push(unreadable);
    return { failed: false, text: parts.join(' ') };
};

/** When a run ended, short: the time today, the day before that. */
const shortTime = (seconds: null | number) => {
    if (!seconds) return '';
    const date = new Date(seconds * 1000);
    return date.toDateString() === new Date().toDateString()
        ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
        : date.toLocaleDateString([], { day: 'numeric', month: 'short' });
};

const SIZE = 28;

/** The Downloader's circle, for a run: every song in one color, by what came of it. */
export const RunRing = ({
    counts,
    label,
    size = SIZE,
}: {
    counts: RunPartCounts;
    label: string;
    size?: number;
}) => {
    const stroke = size / 7;
    return (
        <svg
            aria-label={label}
            className={styles.runRing}
            height={size}
            role="img"
            viewBox={`0 0 ${size} ${size}`}
            width={size}
        >
            {ringArcs(counts).map((arc) => (
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    data-part={arc.part}
                    fill="none"
                    key={arc.part}
                    pathLength={100}
                    r={(size - stroke) / 2}
                    strokeDasharray={`${arc.length} ${100 - arc.length}`}
                    strokeDashoffset={-arc.start}
                    strokeWidth={stroke}
                />
            ))}
        </svg>
    );
};

/**
 * At the end of the tab bar: a circle of what came of the run's songs. While it runs, the circle fills up
 * next to how far it is; once it has ended, next to when. The counts are on hover (with the song it is on),
 * and how it ended was in the toast. It follows the cards: a song moves on from "to review" once settled.
 */
export const RunStatus = ({ className, run }: { className?: string; run: CleanupRun }) => {
    const { t } = useTranslation();
    const history = useQuery(cleanupQueries.history());
    const review = useQuery(cleanupQueries.review());
    const running = run.state === 'running';

    const counts = useMemo(() => {
        const songs = history.data?.runs.find((r) => r.id === run.id)?.songs ?? [];
        return runParts(
            run,
            songs.filter((s) => s.changes.some((c) => !c.undone)).map((s) => s.video_id),
            (review.data?.items ?? []).flatMap((item) =>
                item.kind === 'song' && item.run_id === run.id ? [item.video_id] : [],
            ),
        );
    }, [history.data, review.data, run]);

    // a run that has ended waits for the lists, so its colors don't change right after it shows
    if (!running && (history.isLoading || review.isLoading)) return null;

    const songs = RUN_PARTS.filter((part) => counts[part] > 0).map((part) =>
        t(`mubox.cleanup.lastRun.songs.${running && part === 'left' ? 'toGo' : part}`, {
            count: counts[part],
        }),
    );
    if (run.state === 'failed') songs.push(runError(run));
    const unreadable = unreadableFiles(run);
    if (unreadable.count)
        songs.push(t('mubox.cleanup.lastRun.unreadable', { count: unreadable.count }));
    const starting = running && !run.total;
    const nothing = t(starting ? 'mubox.cleanup.runStarting' : 'mubox.cleanup.lastRun.songs.none');
    const label = songs.filter(Boolean).join(' · ') || nothing;

    // a run with no song to look at has no parts: one color says how it goes
    let whole: RunPart = 'fine';
    if (running) whole = 'left';
    else if (run.state === 'failed') whole = 'failed';

    let text = shortTime(run.finished ?? run.started);
    if (starting) text = nothing;
    else if (running) text = `${run.done} / ${run.total}`;
    else if (run.state === 'stopped') text = t('mubox.cleanup.runStopped', { time: text });
    return (
        <Tooltip
            label={
                <>
                    {running && run.current && <div>{run.current}</div>}
                    {label}
                    {unreadable.names.map((name) => (
                        <div key={name}>{name}</div>
                    ))}
                </>
            }
        >
            <div className={clsx(styles.lastRun, className)} tabIndex={0}>
                <Text className={styles.runText} isMuted size="sm">
                    {text}
                </Text>
                <RunRing counts={run.total ? counts : { ...counts, [whole]: 1 }} label={label} />
            </div>
        </Tooltip>
    );
};
