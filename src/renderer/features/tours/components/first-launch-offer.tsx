import { closeModal, openModal } from '@mantine/modals';
import i18n from 'i18next';

import '/@/renderer/features/mubox/i18n/register';
import { useTourStore } from '/@/renderer/features/tours/store/tour.store';
import { Tour } from '/@/renderer/features/tours/tour-types';
import { ConfirmModal } from '/@/shared/components/modal/modal';
import { Text } from '/@/shared/components/text/text';

const MODAL_ID = 'mubox-tour-offer';

export const openFirstLaunchOffer = (tour: Tour, onAnswered?: () => void) => {
    const { actions } = useTourStore.getState();
    let answered = false;
    const answer = (start: boolean) => {
        answered = true;
        onAnswered?.();
        closeModal(MODAL_ID);
        if (start) actions.start(tour.id);
        else actions.dismiss(tour.id);
    };

    openModal({
        children: (
            <ConfirmModal
                labels={{
                    cancel: i18n.t('mubox.tours.offer.notNow'),
                    confirm: i18n.t('mubox.tours.offer.start'),
                }}
                onCancel={() => answer(false)}
                onConfirm={() => answer(true)}
            >
                <Text>{i18n.t('mubox.tours.offer.body')}</Text>
            </ConfirmModal>
        ),
        closeOnClickOutside: false,
        modalId: MODAL_ID,
        onClose: () => {
            if (answered) return;
            onAnswered?.();
            actions.dismiss(tour.id);
        },
        title: i18n.t('mubox.tours.offer.title'),
    });
};
