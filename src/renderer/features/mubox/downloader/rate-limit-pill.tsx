import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './downloader.module.css';

import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { useQueuePause, useResumeQueue } from '/@/renderer/features/mubox/api/mubox-api';
import { useMuboxAccess } from '/@/renderer/features/mubox/hooks/use-mubox-access';
import { ActionIcon } from '/@/shared/components/action-icon/action-icon';
import { Group } from '/@/shared/components/group/group';
import { toast } from '/@/shared/components/toast/toast';
import { Tooltip } from '/@/shared/components/tooltip/tooltip';

const SIZES = {
    md: { height: 28, stroke: 2.5, width: 68 },
    sm: { height: 20, stroke: 2, width: 52 },
};

/** Starts at the top middle and goes clockwise, so the ring empties back to the top. */
const outline = ({ height, stroke, width }: (typeof SIZES)['md']) => {
    const half = stroke / 2;
    const r = height / 2 - half;
    const left = height / 2;
    const right = width - height / 2;
    return [
        `M ${width / 2} ${half}`,
        `H ${right}`,
        `A ${r} ${r} 0 0 1 ${right} ${height - half}`,
        `H ${left}`,
        `A ${r} ${r} 0 0 1 ${left} ${half}`,
        'Z',
    ].join(' ');
};

const clock = (seconds: number) => {
    const s = Math.max(0, Math.ceil(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** How long YouTube's slow down still lasts, once a second; null when there is none. */
export const usePauseClock = () => {
    // Set in the effect, not while rendering: 0 until the first tick.
    const [now, setNow] = useState(0);

    const pause = useQueuePause();
    const until = pause?.paused ? (pause.paused_until ?? 0) : 0;

    useEffect(() => {
        if (!until) return undefined;
        setNow(Date.now() / 1000);
        const timer = window.setInterval(() => setNow(Date.now() / 1000), 1000);
        return () => window.clearInterval(timer);
    }, [until]);

    const left = until - now;
    if (!pause || !now || left <= 0) return null;

    // A wait read late may have less left than its whole step.
    const whole = Math.max(pause.backoff, left);
    return { left, share: Math.min(100, Math.max(0, (left / whole) * 100)) };
};

export const RatePill = ({
    left,
    share,
    size = 'md',
}: {
    left: number;
    share: number;
    size?: keyof typeof SIZES;
}) => {
    const { t } = useTranslation();
    const { height, stroke, width } = SIZES[size];
    const path = outline(SIZES[size]);
    return (
        <div
            aria-label={t('mubox.downloader.banner.slowDownTime', { time: clock(left) })}
            className={styles.ratePill}
            role="timer"
        >
            <svg height={height} viewBox={`0 0 ${width} ${height}`} width={width}>
                <path className={styles.ratePillTrack} d={path} strokeWidth={stroke} />
                <path
                    className={styles.ratePillLeft}
                    d={path}
                    pathLength={100}
                    strokeDasharray={`${share} 100`}
                    strokeWidth={stroke}
                />
            </svg>
            <span className={styles.ratePillTime}>{clock(left)}</span>
        </div>
    );
};

/** YouTube's slow down; not while paused by hand, when the end of its wait starts nothing. */
export const RateLimitPill = () => {
    const { t } = useTranslation();
    const held = useQueuePause()?.held;
    const resume = useResumeQueue();
    const { isAdmin } = useMuboxAccess();
    const pauseClock = usePauseClock();
    if (held || !pauseClock) return null;

    return (
        <Group gap="sm" wrap="nowrap">
            {isAdmin && (
                <ActionIcon
                    icon="refresh"
                    loading={resume.isPending}
                    onClick={() =>
                        resume.mutate(undefined, {
                            onError: (error) =>
                                toast.error({ message: getMuboxErrorMessage(error) }),
                        })
                    }
                    tooltip={{ label: t('mubox.downloader.banner.tryNow') }}
                    variant="default"
                />
            )}
            <Tooltip label={t('mubox.downloader.banner.slowDown')} multiline w={260} withinPortal>
                <div>
                    <RatePill {...pauseClock} />
                </div>
            </Tooltip>
        </Group>
    );
};
