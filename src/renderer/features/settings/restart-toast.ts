import { t } from 'i18next';
import isElectron from 'is-electron';

import { toast } from '/@/shared/components/toast/toast';

const ipc = isElectron() ? window.api.ipc : null;

export const openRestartRequiredToast = (message?: string) => {
    return toast.warn({
        action: {
            below: true,
            label: t('common.restartNow'),
            onClick: () => {
                ipc?.send('app-restart');
            },
        },
        autoClose: false,
        id: 'restart-toast',
        message: message || t('common.forceRestartRequired'),
        title: t('common.restartRequired'),
    });
};
