import styles from './downloader.module.css';

import { AppIconSelection, Icon } from '/@/shared/components/icon/icon';
import { Tooltip } from '/@/shared/components/tooltip/tooltip';

/**
 * Where a card's song stands: a pick waiting (a quarter of a circle), waiting or being found (half), downloading
 * (three quarters), failed, canceled, downloaded or already downloaded.
 */
export type MarkKind = 'canceled' | 'done' | 'downloading' | 'failed' | 'pick' | 'waiting';

// the mark's color: the theme's own state colors (each theme sets them for its light or dark look); orange for a
// pick, apart from a failure's red, and purple for canceled
const TONE: Record<MarkKind, 'canceled' | 'error' | 'info' | 'pick' | 'success'> = {
    canceled: 'canceled',
    done: 'success',
    downloading: 'info',
    failed: 'error',
    pick: 'pick',
    waiting: 'info',
};

const MARK: Partial<Record<MarkKind, AppIconSelection>> = {
    canceled: 'circleSlash',
    done: 'success',
    failed: 'xCircle',
};

// how much of the circle is filled: the further along, the fuller
const PART: Partial<Record<MarkKind, number>> = { downloading: 0.75, pick: 0.25, waiting: 0.5 };

/** A circle filled from the top, clockwise, by `part`; drawn like the other icons (24 grid, 2 wide outline). */
const Pie = ({ part }: { part: number }) => {
    const angle = 2 * Math.PI * part;
    const x = 12 + 6 * Math.sin(angle);
    const y = 12 - 6 * Math.cos(angle);
    return (
        <svg aria-hidden className={styles.statusPie} viewBox="0 0 24 24">
            <circle cx="12" cy="12" fill="none" r="10" stroke="currentColor" strokeWidth="2" />
            <path
                d={`M12 12 L12 6 A6 6 0 ${part > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`}
                fill="currentColor"
            />
        </svg>
    );
};

/**
 * The status on a card's cover, top left: the ⋮ button's size and corner, but not a button (nothing to click), its
 * icon in the status color on a soft tint of it, always shown. On hover, the status, and for a failure why, in a
 * few plain words.
 */
export const StatusMark = ({
    hint,
    kind,
    label,
}: {
    /** why it failed, in a few plain words */
    hint?: string;
    kind: MarkKind;
    label: string;
}) => {
    const mark = MARK[kind];
    const text = hint ? `${label}: ${hint}` : label;
    return (
        <Tooltip label={text} withinPortal>
            <span aria-label={text} className={styles.statusMark} data-tone={TONE[kind]} role="img">
                {mark ? <Icon icon={mark} size="lg" /> : <Pie part={PART[kind] ?? 0.5} />}
            </span>
        </Tooltip>
    );
};
