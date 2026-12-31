import { closeModal, openModal } from '@mantine/modals';
import i18n from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useUpdateCleanupSettings } from '/@/renderer/features/mubox/api/cleanup-api';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { ConfirmModal } from '/@/shared/components/modal/modal';
import { Text } from '/@/shared/components/text/text';
import { toast } from '/@/shared/components/toast/toast';

const MODAL_ID = 'mubox-auto-fix-question';

const AutoFixQuestion = () => {
    const { t } = useTranslation();
    const save = useUpdateCleanupSettings();
    const [loading, setLoading] = useState(false);

    const answer = async (autoApply: boolean) => {
        setLoading(true);
        try {
            await save.mutateAsync({ auto_apply: autoApply });
            closeModal(MODAL_ID);
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
            setLoading(false);
        }
    };

    return (
        <ConfirmModal
            labels={{
                cancel: t('mubox.cleanup.autoFixQuestion.no'),
                confirm: t('mubox.cleanup.autoFixQuestion.yes'),
            }}
            loading={loading}
            onCancel={() => answer(false)}
            onConfirm={() => answer(true)}
        >
            <Text>{t('mubox.cleanup.autoFixQuestion.body')}</Text>
        </ConfirmModal>
    );
};

/** After a library's first run: may sure fixes be applied on their own? Until the answer, nothing is written. */
export const openAutoFixQuestion = () =>
    openModal({
        children: <AutoFixQuestion />,
        closeOnClickOutside: false,
        closeOnEscape: false,
        modalId: MODAL_ID,
        title: i18n.t('mubox.cleanup.autoFixQuestion.title'),
        withCloseButton: false,
    });
