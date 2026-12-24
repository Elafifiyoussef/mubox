import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './sidebar-status.module.css';

import { SidebarStatus } from '/@/renderer/features/mubox/components/use-sidebar-status';
import { RatePill, usePauseClock } from '/@/renderer/features/mubox/downloader/rate-limit-pill';
import { describeRun, RunRing } from '/@/renderer/features/mubox/health/run-progress';
import { SidebarKind } from '/@/renderer/features/mubox/lib/sidebar-status';
import { Icon } from '/@/shared/components/icon/icon';
import { Text } from '/@/shared/components/text/text';
import { Tooltip } from '/@/shared/components/tooltip/tooltip';

const RING = 18;

/** Small, like the text it explains: the app's usual hover text is larger than the sidebar's own. */
const HINT = {
    fontSize: 'var(--theme-font-size-sm)',
    padding: 'var(--theme-spacing-xs) var(--theme-spacing-sm)',
    whiteSpace: 'pre-line',
} as const;

const TONE: Partial<Record<SidebarKind, string>> = {
    attention: 'attention',
    done: 'done',
    failed: 'problem',
    paused: 'paused',
    stopped: 'attention',
    stuck: 'problem',
    waiting: 'problem',
    working: 'working',
};

const useStatusText = ({ counts, done, kind, lost, run, total }: SidebarStatus) => {
    const { t } = useTranslation();
    const parts = [
        counts.fine > 0 && !run && t('mubox.downloader.ring.done', { count: counts.fine }),
        counts.review > 0 &&
            t(run ? 'mubox.cleanup.lastRun.songs.review' : 'mubox.sidebar.toChoose', {
                count: counts.review,
            }),
        counts.failed > 0 &&
            t(run ? 'mubox.cleanup.lastRun.songs.failed' : 'mubox.sidebar.failedSongs', {
                count: counts.failed,
            }),
        counts.left > 0 && t('mubox.cleanup.lastRun.songs.toGo', { count: counts.left }),
    ].filter(Boolean);
    const summary = parts.join(' · ');

    if (kind === 'stuck') {
        return {
            hint: t(lost ? 'mubox.status.unreachable' : 'mubox.sidebar.stuckHint'),
            text: t('mubox.sidebar.stuck'),
        };
    }
    if (kind === 'working') {
        return {
            hint: [run?.current, summary].filter(Boolean).join('\n'),
            text: total > 0 ? `${done} / ${total}` : t('mubox.cleanup.runStarting'),
        };
    }
    if (kind === 'paused') return { hint: summary, text: t('mubox.sidebar.paused') };
    if (kind === 'attention') return { hint: summary, text: '' };
    if (kind === 'done' || kind === 'failed' || kind === 'stopped') {
        return { hint: run ? describeRun(run).text : summary, text: t(`mubox.sidebar.${kind}`) };
    }
    return { hint: '', text: '' };
};

const Countdown = () => {
    const { t } = useTranslation();
    const clock = usePauseClock();
    if (!clock) return null;
    return (
        <Tooltip label={t('mubox.sidebar.slowDown')} style={HINT}>
            <div className={styles.status}>
                <RatePill {...clock} size="sm" />
            </div>
        </Tooltip>
    );
};

/** What a page is doing now, at the far right of its sidebar entry; nothing while nothing goes on. */
export const SidebarStatusMark = ({ status }: { status: SidebarStatus }) => {
    const { hint, text } = useStatusText(status);
    const { counts, kind, total } = status;

    if (kind === 'idle') return null;
    if (kind === 'waiting') return <Countdown />;

    const label = hint || text;
    const problem = kind === 'failed' || kind === 'stuck';
    // finished after Clear finished or a restart: the songs are not in the list any more
    const shown = total > 0 ? counts : { ...counts, [kind === 'done' ? 'fine' : 'left']: 1 };
    return (
        <Tooltip label={label} maw={320} style={HINT}>
            <div className={styles.status}>
                {text && (
                    <Text className={styles.text} isMuted size="sm">
                        {text}
                    </Text>
                )}
                {kind === 'paused' ? (
                    <Icon className={styles.pause} color="muted" fill="muted" icon="mediaPause" />
                ) : problem ? (
                    <Icon color="error" icon="xCircle" size={RING} />
                ) : (
                    <RunRing counts={shown} label={label} size={RING} />
                )}
            </div>
        </Tooltip>
    );
};

/** The collapsed sidebar has no room for words: a dot on the icon says it. */
export const SidebarStatusDot = ({
    children,
    status,
}: {
    children: ReactNode;
    status: SidebarStatus;
}) => {
    const tone = TONE[status.kind];
    if (!tone) return children;
    return (
        <span className={styles.dotIcon}>
            {children}
            <span aria-hidden className={styles.dot} data-tone={tone} />
        </span>
    );
};
