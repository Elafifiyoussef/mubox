import { closeModal, openModal } from '@mantine/modals';
import { useQueryClient } from '@tanstack/react-query';
import i18n from 'i18next';
import { useTranslation } from 'react-i18next';

import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { useWrongSong } from '/@/renderer/features/mubox/api/mubox-api';
import { afterMuboxChange } from '/@/renderer/features/mubox/batch/after-change';
import '/@/renderer/features/mubox/i18n/register';
import { ConfirmModal } from '/@/shared/components/modal/modal';
import { Text } from '/@/shared/components/text/text';
import { toast } from '/@/shared/components/toast/toast';

const WrongSongBody = ({
    jobId,
    modalId,
    title,
}: {
    jobId: number;
    modalId: string;
    title: string;
}) => {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const wrongSong = useWrongSong();

    const run = () =>
        wrongSong.mutate(jobId, {
            onError: (error) => toast.error({ message: getMuboxErrorMessage(error) }),
            onSuccess: (result) => {
                afterMuboxChange(queryClient, { fast: true });
                toast.success({
                    message: t(
                        result.state === 'needs_check'
                            ? 'mubox.downloader.wrongSong.done'
                            : 'mubox.downloader.wrongSong.searching',
                        { title },
                    ),
                });
                closeModal(modalId);
            },
        });

    return (
        <ConfirmModal
            labels={{
                cancel: t('mubox.downloader.wrongSong.cancel'),
                confirm: t('mubox.downloader.wrongSong.confirm'),
            }}
            loading={wrongSong.isPending}
            onCancel={() => closeModal(modalId)}
            onConfirm={run}
        >
            <Text>{t('mubox.downloader.wrongSong.body', { title })}</Text>
        </ConfirmModal>
    );
};

let counter = 0;

export function openWrongSongDialog(jobId: number, title: string) {
    const modalId = `mubox-wrong-song-${(counter += 1)}`;
    openModal({
        children: <WrongSongBody jobId={jobId} modalId={modalId} title={title} />,
        closeOnClickOutside: false,
        modalId,
        title: i18n.t('mubox.downloader.wrongSong.title'),
    });
}
