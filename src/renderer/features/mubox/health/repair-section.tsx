import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './health.module.css';

import {
    applyRepairs,
    cleanupQueries,
    dismissRepairs,
    useInvalidateCleanup,
} from '/@/renderer/features/mubox/api/cleanup-api';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { ChangeText } from '/@/renderer/features/mubox/health/change-table';
import { ListGroup, ListState, SongLine } from '/@/renderer/features/mubox/health/lists';
import { LockButton } from '/@/renderer/features/mubox/health/lock-button';
import { Button } from '/@/shared/components/button/button';
import { toast } from '/@/shared/components/toast/toast';

/**
 * Songs the cleanup moved off their YouTube album's release before the rework (an older EP in place of
 * the compilation they came from). Nothing changes until Move them back: one History entry, undoable,
 * that leaves locked and hand-edited fields alone. Leave it keeps a song where it is, off this list.
 */
export const RepairSection = () => {
    const { t } = useTranslation();
    const query = useQuery(cleanupQueries.repairs());
    const invalidate = useInvalidateCleanup();
    const [busy, setBusy] = useState(false);
    const items = query.data?.items ?? [];

    const act = async (task: () => Promise<string>) => {
        setBusy(true);
        try {
            toast.success({ message: await task() });
            invalidate();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(false);
        }
    };

    // a locked song stays where it is, so it isn't counted
    const movable = items.filter((i) => !i.locked).length;

    const moveBack = () =>
        act(async () => {
            const result = await applyRepairs();
            return t('mubox.cleanup.repair.done', { count: result.songs });
        });

    const leave = (videoId: string) =>
        act(async () => {
            await dismissRepairs([videoId]);
            return t('mubox.cleanup.repair.left');
        });

    return (
        <ListState empty={items.length === 0} emptyTitle="mubox.cleanup.repair.empty" query={query}>
            <div className={styles.page}>
                <ListGroup
                    actions={
                        <Button
                            disabled={busy || movable === 0}
                            onClick={moveBack}
                            variant="filled"
                        >
                            {t('mubox.cleanup.repair.apply', { count: movable })}
                        </Button>
                    }
                    note={t('mubox.cleanup.repair.help')}
                    title={t('mubox.cleanup.repair.title')}
                >
                    {items.map((item) => (
                        <SongLine
                            after={
                                <>
                                    {item.locked && <LockButton videoId={item.video_id} />}
                                    <Button
                                        disabled={busy}
                                        onClick={() => leave(item.video_id)}
                                        size="compact-sm"
                                        variant="subtle"
                                    >
                                        {t('mubox.cleanup.repair.leave')}
                                    </Button>
                                </>
                            }
                            key={item.video_id}
                            sub={
                                <div className={styles.changeLine}>
                                    <ChangeText
                                        after={item.target ?? ''}
                                        before={item.current ?? ''}
                                    />
                                    {item.track !== null && (
                                        <span className={styles.optionMeta}>
                                            {t('mubox.cleanup.repair.track', { track: item.track })}
                                        </span>
                                    )}
                                </div>
                            }
                            title={item.title}
                            videoId={item.video_id}
                        />
                    ))}
                </ListGroup>
            </div>
        </ListState>
    );
};
