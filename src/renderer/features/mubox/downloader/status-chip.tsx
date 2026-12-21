import styles from './downloader.module.css';

import { Badge } from '/@/shared/components/badge/badge';
import { AppIconSelection, Icon } from '/@/shared/components/icon/icon';
import { Tooltip } from '/@/shared/components/tooltip/tooltip';

/**
 * Where a card's song stands, as a small tinted chip: a pick waiting (a quarter of a circle), waiting or being
 * found (half), downloading (three quarters), failed, canceled, downloaded or already downloaded.
 */
export type ChipKind = 'canceled' | 'done' | 'downloading' | 'failed' | 'pick' | 'waiting';

// the chip's color: the theme's own state colors (each theme sets them for its light or dark look); orange for a
// pick, apart from a failure's red
const TONE: Record<ChipKind, 'error' | 'info' | 'muted' | 'pick' | 'success'> = {
    canceled: 'muted',
    done: 'success',
    downloading: 'info',
    failed: 'error',
    pick: 'pick',
    waiting: 'info',
};

const MARK: Partial<Record<ChipKind, AppIconSelection>> = {
    canceled: 'circleSlash',
    done: 'success',
    failed: 'xCircle',
};

// how much of the circle is filled: the further along, the fuller
const PART: Partial<Record<ChipKind, number>> = { downloading: 0.75, pick: 0.25, waiting: 0.5 };

/** A circle filled from the top, clockwise, by `part` (a quarter, a half, three quarters). */
const Pie = ({ part }: { part: number }) => {
    const angle = 2 * Math.PI * part;
    const x = 8 + 4.5 * Math.sin(angle);
    const y = 8 - 4.5 * Math.cos(angle);
    return (
        <svg aria-hidden className={styles.statusChipPie} viewBox="0 0 16 16">
            <circle cx="8" cy="8" fill="none" r="6.75" stroke="currentColor" strokeWidth="1.5" />
            <path
                d={`M8 8 L8 3.5 A4.5 4.5 0 ${part > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`}
                fill="currentColor"
            />
        </svg>
    );
};

export const StatusChip = ({
    hint,
    kind,
    label,
}: {
    /** on hover: why it failed, in a few plain words */
    hint?: string;
    kind: ChipKind;
    label: string;
}) => {
    const mark = MARK[kind];
    const part = PART[kind];
    const chip = (
        <Badge
            className={styles.statusChip}
            data-tone={TONE[kind]}
            leftSection={
                mark ? <Icon icon={mark} size="sm" /> : part ? <Pie part={part} /> : undefined
            }
            tabIndex={hint ? 0 : undefined}
        >
            {label}
        </Badge>
    );
    return hint ? (
        <Tooltip label={hint} withinPortal>
            {chip}
        </Tooltip>
    ) : (
        chip
    );
};
