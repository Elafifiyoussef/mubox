import { closeModal, openModal } from '@mantine/modals';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { isLocalApp } from '/@/renderer/features/local-library/is-local-app';
import {
    clearListening,
    exportListening,
    listeningKeys,
    listeningQueries,
    ListeningSummary,
    setListeningOn,
} from '/@/renderer/features/mubox/api/listening-api';
import { useMuboxAccess } from '/@/renderer/features/mubox/hooks/use-mubox-access';
import '/@/renderer/features/mubox/i18n/register';
import {
    SettingOption,
    SettingsSection,
} from '/@/renderer/features/settings/components/settings-section';
import { Button } from '/@/shared/components/button/button';
import { DropdownMenu } from '/@/shared/components/dropdown-menu/dropdown-menu';
import { Group } from '/@/shared/components/group/group';
import { ConfirmModal } from '/@/shared/components/modal/modal';
import { Switch } from '/@/shared/components/switch/switch';
import { Text } from '/@/shared/components/text/text';
import { toast } from '/@/shared/components/toast/toast';

const CLEAR_MODAL = 'mubox-listening-clear';
const REFRESH_MS = 15_000;

const showError = (error: Error) => toast.error({ message: error.message });

const startOfToday = () => Math.floor(new Date().setHours(0, 0, 0, 0) / 1000);
const anHourAgo = () => Math.floor(Date.now() / 1000) - 3600;

const ListeningOptions = ({ summary }: { summary: ListeningSummary }) => {
    const { t } = useTranslation();
    const queryClient = useQueryClient();

    const refresh = () => queryClient.invalidateQueries({ queryKey: listeningKeys.summary() });

    const clear = async (from?: number) => {
        try {
            const { deleted } = await clearListening(from);
            toast.success({ message: t('mubox.listening.cleared', { count: deleted }) });
            refresh();
        } catch (error) {
            showError(error as Error);
        }
    };

    const confirmClear = (question: string, from?: number) =>
        openModal({
            children: (
                <ConfirmModal
                    labels={{
                        cancel: t('common.cancel'),
                        confirm: t('mubox.listening.clear'),
                    }}
                    onCancel={() => closeModal(CLEAR_MODAL)}
                    onConfirm={() => {
                        closeModal(CLEAR_MODAL);
                        void clear(from);
                    }}
                >
                    <Text>{question}</Text>
                </ConfirmModal>
            ),
            modalId: CLEAR_MODAL,
            title: t('mubox.listening.title'),
        });

    const options: SettingOption[] = [
        {
            control: (
                <Switch
                    aria-label={t('mubox.listening.keep')}
                    checked={summary.on}
                    onChange={(event) =>
                        setListeningOn(event.currentTarget.checked).then(refresh).catch(showError)
                    }
                />
            ),
            description: t('mubox.listening.keepDescription'),
            title: t('mubox.listening.keep'),
        },
        {
            control: (
                <Group gap="sm" wrap="nowrap">
                    <DropdownMenu position="bottom-end">
                        <DropdownMenu.Target>
                            <Button disabled={!summary.plays} variant="default">
                                {t('mubox.listening.export')}
                            </Button>
                        </DropdownMenu.Target>
                        <DropdownMenu.Dropdown>
                            <DropdownMenu.Item
                                onClick={() => exportListening('csv').catch(showError)}
                            >
                                {t('mubox.listening.exportCsv')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Item
                                onClick={() => exportListening('json').catch(showError)}
                            >
                                {t('mubox.listening.exportJson')}
                            </DropdownMenu.Item>
                        </DropdownMenu.Dropdown>
                    </DropdownMenu>
                    <DropdownMenu position="bottom-end">
                        <DropdownMenu.Target>
                            <Button variant="default">{t('mubox.listening.clear')}</Button>
                        </DropdownMenu.Target>
                        <DropdownMenu.Dropdown>
                            <DropdownMenu.Item
                                onClick={() =>
                                    confirmClear(t('mubox.listening.clearConfirmHour'), anHourAgo())
                                }
                            >
                                {t('mubox.listening.clearHour')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Item
                                onClick={() =>
                                    confirmClear(
                                        t('mubox.listening.clearConfirmToday'),
                                        startOfToday(),
                                    )
                                }
                            >
                                {t('mubox.listening.clearToday')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Item
                                onClick={() => confirmClear(t('mubox.listening.clearConfirmAll'))}
                            >
                                {t('mubox.listening.clearAll')}
                            </DropdownMenu.Item>
                        </DropdownMenu.Dropdown>
                    </DropdownMenu>
                </Group>
            ),
            description: t(
                isLocalApp ? 'mubox.listening.privacyLocal' : 'mubox.listening.privacy',
                {
                    count: summary.plays,
                },
            ),
            title: t('mubox.listening.saved'),
        },
    ];

    return <SettingsSection options={options} title={t('mubox.listening.title')} />;
};

/** Settings > General > Listening history: each user's own. */
export const ListeningSettings = memo(() => {
    const { isSupported } = useMuboxAccess();
    const { data: summary } = useQuery({
        ...listeningQueries.summary(),
        enabled: isSupported,
        refetchInterval: REFRESH_MS,
    });

    return summary ? <ListeningOptions summary={summary} /> : <></>;
});
