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

const WIDTH = 68;
const HEIGHT = 28;
const STROKE = 2.5;

/** Starts at the top middle and goes clockwise, so the ring empties back to the top. */
const outline = () => {
    const half = STROKE / 2;
    const r = HEIGHT / 2 - half;
    const left = HEIGHT / 2;
    const right = WIDTH - HEIGHT / 2;
    return [
        `M ${WIDTH / 2} ${half}`,
        `H ${right}`,
        `A ${r} ${r} 0 0 1 ${right} ${HEIGHT - half}`,
        `H ${left}`,
        `A ${r} ${r} 0 0 1 ${left} ${half}`,
        'Z',
    ].join(' ');
};

const PATH = outline();

const clock = (seconds: number) => {
    const s = Math.max(0, Math.ceil(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const RateLimitPill = () => {
    const { t } = useTranslation();
    const resume = useResumeQueue();
    const { isAdmin } = useMuboxAccess();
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
    const share = Math.min(100, Math.max(0, (left / whole) * 100));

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
                <div
                    aria-label={t('mubox.downloader.banner.slowDownTime', { time: clock(left) })}
                    className={styles.ratePill}
                    role="timer"
                >
                    <svg height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width={WIDTH}>
                        <path className={styles.ratePillTrack} d={PATH} strokeWidth={STROKE} />
                        <path
                            className={styles.ratePillLeft}
                            d={PATH}
                            pathLength={100}
                            strokeDasharray={`${share} 100`}
                            strokeWidth={STROKE}
                        />
                    </svg>
                    <span className={styles.ratePillTime}>{clock(left)}</span>
                </div>
            </Tooltip>
        </Group>
    );
};
