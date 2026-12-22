import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import listStyles from '../library/library.module.css';
import styles from './health.module.css';

import {
    applyRepairs,
    cleanupQueries,
    dismissRepairs,
    useInvalidateCleanup,
} from '/@/renderer/features/mubox/api/cleanup-api';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { ListState, SongLine } from '/@/renderer/features/mubox/health/lists';
import { Button } from '/@/shared/components/button/button';
import { Icon } from '/@/shared/components/icon/icon';
import { Text } from '/@/shared/components/text/text';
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
                <div className={styles.card}>
                    <Text isMuted size="sm">
                        {t('mubox.cleanup.repair.help')}
                    </Text>
                    <ul className={listStyles.list}>
                        {items.map((item) => (
                            <SongLine
                                after={
                                    <>
                                        {item.locked && <Icon color="muted" icon="lock" />}
                                        <Button
                                            disabled={busy}
                                            onClick={() => leave(item.video_id)}
                                            variant="subtle"
                                        >
                                            {t('mubox.cleanup.repair.leave')}
                                        </Button>
                                    </>
                                }
                                key={item.video_id}
                                sub={t('mubox.cleanup.repair.move', {
                                    current: item.current ?? '',
                                    target: item.target ?? '',
                                    track: item.track ?? '-',
                                })}
                                title={item.title}
                                videoId={item.video_id}
                            />
                        ))}
                    </ul>
                    <div className={styles.actions}>
                        <Button disabled={busy} onClick={moveBack} variant="filled">
                            {t('mubox.cleanup.repair.apply', { count: items.length })}
                        </Button>
                    </div>
                </div>
            </div>
        </ListState>
    );
};
