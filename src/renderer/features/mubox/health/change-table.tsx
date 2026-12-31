import clsx from 'clsx';
import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './health.module.css';

import { CleanupCover } from '/@/renderer/features/mubox/api/cleanup-api';
import { CoverButton } from '/@/renderer/features/mubox/health/cover-viewer';
import { fieldLabel } from '/@/renderer/features/mubox/health/format';
import {
    COVER_TILE,
    useMuboxCoverSrc,
    useOldCoverSrc,
} from '/@/renderer/features/mubox/hooks/use-mubox-cover';
import { diffText } from '/@/renderer/features/mubox/lib/text-diff';
import { Icon } from '/@/shared/components/icon/icon';
import { Table } from '/@/shared/components/table/table';

/**
 * A change in one line: what goes is crossed out in red, what comes is green, and what stays
 * is plain. An undone change keeps its marks without the colors.
 */
export const ChangeText = ({
    after,
    before,
    undone,
}: {
    after: string;
    before: string;
    undone?: boolean;
}) => (
    <span className={clsx(styles.changeText, undone && styles.changeUndone)}>
        {diffText(before, after).map(({ kind, text }, index) => {
            if (kind === 'kept') return <span key={index}>{text}</span>;
            if (kind === 'removed') {
                return (
                    <del className={styles.removed} key={index}>
                        {text}
                    </del>
                );
            }
            return (
                <ins className={styles.added} key={index}>
                    {text}
                </ins>
            );
        })}
    </span>
);

interface ChangeRowProps {
    /** The change: marked text, pictures, or a box to type in. */
    children: ReactNode;
    /** The end of the line: the menu of choices, or Undo. None when there is nothing to choose. */
    end?: ReactNode;
    field: string;
}

/** One change on one line: the field, what changes, and what can be done about it. */
export const ChangeRow = ({ children, end, field }: ChangeRowProps) => (
    <Table.Tr>
        <Table.Td className={styles.fieldCell}>{fieldLabel(field)}</Table.Td>
        <Table.Td>
            <div className={styles.changeLine}>{children}</div>
        </Table.Td>
        <Table.Td className={styles.endCell}>{end}</Table.Td>
    </Table.Tr>
);

/** The rows of a card, in the same plain table as the hotkeys in Settings. */
export const ChangeTable = ({ children }: { children: ReactNode }) => (
    <Table
        borderColor="var(--theme-colors-border)"
        className={styles.changes}
        highlightOnHover={false}
        withRowBorders
    >
        <Table.Tbody>{children}</Table.Tbody>
    </Table>
);

/**
 * A cover as a thumbnail and its size, marked like text when it goes or comes; a click opens it in full.
 * The song's cover file is only the one it has now. A cover that isn't on the song any more (live false) is
 * the copy kept for undo when `changeId` names its change, else an empty box with its size.
 */
export const CoverThumb = ({
    change,
    changeId,
    cover,
    live = true,
    undone,
    videoId,
}: {
    change?: 'added' | 'removed';
    changeId?: number;
    cover: CleanupCover | null;
    live?: boolean;
    undone?: boolean;
    videoId: string;
}) => {
    const { t } = useTranslation();
    const now = useMuboxCoverSrc(live ? videoId : undefined, COVER_TILE);
    const old = useOldCoverSrc(live ? undefined : changeId);
    const src = live ? !now.failed && now.src : old;
    const Size = change ? (change === 'added' ? 'ins' : 'del') : 'span';
    return (
        <span className={clsx(styles.thumb, undone && styles.changeUndone)}>
            {cover && src ? (
                <CoverButton src={live ? undefined : src} videoId={live ? videoId : undefined}>
                    <img alt="" decoding="async" loading="lazy" src={src} />
                </CoverButton>
            ) : (
                <span className={styles.thumbEmpty}>
                    <Icon color="muted" icon="emptySongImage" size="lg" />
                </span>
            )}
            <Size className={change && styles[change]}>
                {cover?.width
                    ? t('mubox.cleanup.cover.size', { height: cover.height, width: cover.width })
                    : t('mubox.cleanup.cover.none')}
            </Size>
        </span>
    );
};
