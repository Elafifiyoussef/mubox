import { closeModal, openModal } from '@mantine/modals';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import listStyles from '../library/library.module.css';
import styles from './health.module.css';

import {
    cleanupQueries,
    dismissUploaderSuggestion,
    removeUploaderRule,
    saveUploaderRule,
    UploaderRule,
    useInvalidateCleanup,
} from '/@/renderer/features/mubox/api/cleanup-api';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { ListState } from '/@/renderer/features/mubox/health/lists';
import { Button } from '/@/shared/components/button/button';
import { Group } from '/@/shared/components/group/group';
import { Icon } from '/@/shared/components/icon/icon';
import { ConfirmModal } from '/@/shared/components/modal/modal';
import { Select } from '/@/shared/components/select/select';
import { Stack } from '/@/shared/components/stack/stack';
import { TextInput } from '/@/shared/components/text-input/text-input';
import { Text } from '/@/shared/components/text/text';
import { toast } from '/@/shared/components/toast/toast';

type Rule = Pick<UploaderRule, 'artist' | 'kind' | 'uploader'>;

const RULE_MODAL = 'mubox-cleanup-uploader-rule';
const REMOVE_MODAL = 'mubox-cleanup-uploader-remove';

const RuleForm = ({ initial, onSave }: { initial: Rule; onSave: (rule: Rule) => void }) => {
    const { t } = useTranslation();
    const [rule, setRule] = useState<Rule>(initial);
    const saved = useRef(false);
    const ready = rule.uploader.trim() && (rule.kind !== 'artist' || (rule.artist ?? '').trim());
    return (
        <Stack gap="md">
            <TextInput
                label={t('mubox.cleanup.uploaders.uploader')}
                onChange={(event) => setRule({ ...rule, uploader: event.currentTarget.value })}
                value={rule.uploader}
            />
            <Select
                data={(['artist', 'title', 'uploader'] as const).map((kind) => ({
                    label: t(`mubox.cleanup.uploaders.kindChoice.${kind}`),
                    value: kind,
                }))}
                label={t('mubox.cleanup.uploaders.rule')}
                onChange={(value) => value && setRule({ ...rule, kind: value as Rule['kind'] })}
                value={rule.kind}
            />
            {rule.kind === 'artist' && (
                <TextInput
                    label={t('mubox.cleanup.uploaders.artist')}
                    onChange={(event) => setRule({ ...rule, artist: event.currentTarget.value })}
                    value={rule.artist ?? ''}
                />
            )}
            <Group gap="sm" justify="flex-end">
                <Button onClick={() => closeModal(RULE_MODAL)} variant="default">
                    {t('mubox.cleanup.uploaders.cancel')}
                </Button>
                <Button
                    disabled={!ready}
                    onClick={() => {
                        // the window is outside the page's double-click guard
                        if (saved.current) return;
                        saved.current = true;
                        closeModal(RULE_MODAL);
                        onSave({ ...rule, artist: rule.kind === 'artist' ? rule.artist : null });
                    }}
                    variant="filled"
                >
                    {t('mubox.cleanup.uploaders.save')}
                </Button>
            </Group>
        </Stack>
    );
};

/**
 * Who an uploader's songs are by, when the channel name says nothing: rules you add, change and remove,
 * and the rules suggested once by songs that turned out to be by one other artist. After a change, that
 * uploader's songs are looked at again and what that finds goes to review.
 */
export const UploadersSection = () => {
    const { t } = useTranslation();
    const query = useQuery(cleanupQueries.uploaders());
    const invalidate = useInvalidateCleanup();
    const queryClient = useQueryClient();
    const [busy, setBusy] = useState(false);
    const rules = query.data?.rules ?? [];
    const suggestions = query.data?.suggestions ?? [];

    const act = async (task: () => Promise<null | string>) => {
        setBusy(true);
        try {
            const message = await task();
            if (message) toast.success({ message });
            invalidate();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(false);
        }
    };

    const save = (rule: Rule) =>
        act(async () => {
            const result = await saveUploaderRule(rule);
            const running = !!queryClient.getQueryData(cleanupQueries.summary().queryKey)?.status
                .running;
            if (result.songs === 0) {
                toast.warn({ message: t('mubox.cleanup.uploaders.noSongs') });
                return null;
            }
            const saved = t(
                running
                    ? 'mubox.cleanup.uploaders.savedNextCheck'
                    : 'mubox.cleanup.uploaders.saved',
                { count: result.looking_again ?? 0 },
            );
            if (!result.replaced) return saved;
            const before = t(`mubox.cleanup.uploaders.kind.${result.replaced.kind}`, {
                artist: result.replaced.artist ?? '',
            });
            return `${t('mubox.cleanup.uploaders.replaced', { rule: before, uploader: rule.uploader })} ${saved}`;
        });

    const edit = (initial: Rule) =>
        openModal({
            children: <RuleForm initial={initial} onSave={save} />,
            modalId: RULE_MODAL,
            title: t('mubox.cleanup.uploaders.editTitle'),
        });

    const remove = (uploader: string) =>
        act(async () => {
            const result = await removeUploaderRule(uploader);
            return t('mubox.cleanup.uploaders.removed', { count: result.looking_again });
        });

    const confirmRemove = (uploader: string) => {
        let done = false;
        openModal({
            children: (
                <ConfirmModal
                    labels={{
                        cancel: t('mubox.cleanup.uploaders.cancel'),
                        confirm: t('mubox.cleanup.uploaders.remove'),
                    }}
                    onCancel={() => closeModal(REMOVE_MODAL)}
                    onConfirm={() => {
                        if (done) return;
                        done = true;
                        closeModal(REMOVE_MODAL);
                        void remove(uploader);
                    }}
                >
                    <Text>{t('mubox.cleanup.uploaders.removeConfirm', { uploader })}</Text>
                </ConfirmModal>
            ),
            closeOnClickOutside: false,
            modalId: REMOVE_MODAL,
            title: t('mubox.cleanup.uploaders.editTitle'),
        });
    };

    const dismiss = (uploader: string) =>
        act(async () => {
            await dismissUploaderSuggestion(uploader);
            return t('mubox.cleanup.uploaders.dismissed');
        });

    return (
        <div className={styles.page}>
            <div className={`${styles.actions} ${styles.aboveList}`}>
                <Text isMuted size="sm" style={{ flex: 1 }}>
                    {t('mubox.cleanup.uploaders.help')}
                </Text>
                <Button
                    disabled={busy}
                    leftSection={<Icon icon="add" />}
                    onClick={() => edit({ artist: '', kind: 'artist', uploader: '' })}
                    variant="default"
                >
                    {t('mubox.cleanup.uploaders.add')}
                </Button>
            </div>
            <ListState
                empty={rules.length === 0 && suggestions.length === 0}
                emptyIcon="user"
                emptyTitle="mubox.cleanup.uploaders.empty"
                query={query}
            >
                <ul className={styles.list}>
                    {suggestions.map((s) => (
                        <li className={styles.row} key={s.uploader}>
                            <span className={styles.headIcon}>
                                <Icon color="muted" icon="user" size="lg" />
                            </span>
                            <Text>
                                {t('mubox.cleanup.uploaders.suggestion', {
                                    artist: s.artist,
                                    count: s.songs,
                                    uploader: s.uploader,
                                })}
                            </Text>
                            <div className={styles.actions}>
                                <Button
                                    disabled={busy}
                                    onClick={() => dismiss(s.uploader)}
                                    size="compact-sm"
                                    variant="default"
                                >
                                    {t('mubox.cleanup.uploaders.dismiss')}
                                </Button>
                                <Button
                                    disabled={busy}
                                    onClick={() =>
                                        save({
                                            artist: s.artist,
                                            kind: 'artist',
                                            uploader: s.uploader,
                                        })
                                    }
                                    size="compact-sm"
                                    variant="filled"
                                >
                                    {t('mubox.cleanup.uploaders.addSuggested')}
                                </Button>
                            </div>
                        </li>
                    ))}
                    {rules.map((rule) => (
                        <li className={styles.row} key={rule.uploader}>
                            <span className={styles.headIcon}>
                                <Icon color="muted" icon="user" size="lg" />
                            </span>
                            <div style={{ minWidth: 0 }}>
                                <div className={`${listStyles.titleText} ${styles.rowTitle}`}>
                                    {rule.uploader}
                                </div>
                                <div className={listStyles.sub}>
                                    {t(`mubox.cleanup.uploaders.kind.${rule.kind}`, {
                                        artist: rule.artist ?? '',
                                    })}
                                    {' · '}
                                    {t('mubox.cleanup.uploaders.songs', { count: rule.songs })}
                                </div>
                            </div>
                            <div className={`${listStyles.badges} ${styles.rowEnd}`}>
                                <Button
                                    disabled={busy}
                                    onClick={() => edit(rule)}
                                    size="compact-sm"
                                    variant="subtle"
                                >
                                    {t('mubox.cleanup.uploaders.edit')}
                                </Button>
                                <Button
                                    disabled={busy}
                                    onClick={() => confirmRemove(rule.uploader)}
                                    size="compact-sm"
                                    variant="subtle"
                                >
                                    {t('mubox.cleanup.uploaders.remove')}
                                </Button>
                            </div>
                        </li>
                    ))}
                </ul>
            </ListState>
        </div>
    );
};
