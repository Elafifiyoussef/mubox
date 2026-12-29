import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import listStyles from '../library/library.module.css';
import styles from './health.module.css';

import {
    CleanupChoice,
    undoChoice,
    useInvalidateCleanup,
} from '/@/renderer/features/mubox/api/cleanup-api';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { MuboxCover } from '/@/renderer/features/mubox/components/mubox-cover';
import { formatDate, namesLine } from '/@/renderer/features/mubox/health/format';
import { Accordion } from '/@/shared/components/accordion/accordion';
import { Button } from '/@/shared/components/button/button';
import { Icon } from '/@/shared/components/icon/icon';
import { toast } from '/@/shared/components/toast/toast';

/** What the choice is about: its songs by name, or the track or uploader it names. */
export const choiceTitle = (choice: CleanupChoice) =>
    choice.kind === 'missing' || choice.kind === 'uploader'
        ? (choice.title ?? choice.key)
        : [...new Set(choice.songs.map((s) => s.title || s.video_id))].join(', ');

const choiceSub = (choice: CleanupChoice) =>
    choice.kind === 'missing'
        ? choice.album
        : namesLine([...new Set(choice.songs.flatMap((s) => [s.artist, s.album]))]);

/**
 * What you said that changed no file ("Not a duplicate", "Not the same album", ...), folded above the runs in
 * History, each with Undo: what it hid is listed again.
 */
export const ChoicesItem = ({ choices }: { choices: CleanupChoice[] }) => {
    const { t } = useTranslation();
    const invalidate = useInvalidateCleanup();
    const [busy, setBusy] = useState(false);

    const undo = async (choice: CleanupChoice) => {
        setBusy(true);
        try {
            await undoChoice(choice);
            toast.success({ message: t('mubox.cleanup.choices.undone') });
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(false);
            invalidate();
        }
    };

    return (
        <Accordion.Item value="choices">
            <Accordion.Control>
                {t('mubox.cleanup.choices.title', { count: choices.length })}
            </Accordion.Control>
            <Accordion.Panel>
                <ul className={styles.list}>
                    {choices.map((choice) => {
                        const said = t(
                            choice.kind === 'missing'
                                ? `mubox.cleanup.choices.kinds.missing_${choice.answer ?? 'hide'}`
                                : `mubox.cleanup.choices.kinds.${choice.kind}`,
                        );
                        const title = choiceTitle(choice);
                        return (
                            <li className={styles.row} key={`${choice.kind} ${choice.key}`}>
                                {choice.songs.length > 0 ? (
                                    <MuboxCover videoId={choice.songs[0].video_id} />
                                ) : (
                                    <span className={styles.headIcon}>
                                        <Icon color="muted" icon="emptySongImage" />
                                    </span>
                                )}
                                <div style={{ minWidth: 0 }}>
                                    <span
                                        className={`${listStyles.titleText} ${styles.rowTitle}`}
                                        title={title}
                                    >
                                        {title}
                                    </span>
                                    <div className={listStyles.sub}>
                                        {namesLine([
                                            said,
                                            formatDate(choice.created),
                                            choiceSub(choice) ?? null,
                                        ])}
                                    </div>
                                </div>
                                <div className={`${listStyles.badges} ${styles.rowEnd}`}>
                                    <Button
                                        disabled={busy}
                                        onClick={() => undo(choice)}
                                        size="compact-sm"
                                        variant="subtle"
                                    >
                                        {t('mubox.cleanup.history.undo')}
                                    </Button>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </Accordion.Panel>
        </Accordion.Item>
    );
};
