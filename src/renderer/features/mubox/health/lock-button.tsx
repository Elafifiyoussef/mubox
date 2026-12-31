import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';

import { ActionIcon } from '/@/shared/components/action-icon/action-icon';

/** Opens the Locked tab at a song's lock. Set by the Library Health page. */
export const OpenLockContext = createContext<(videoId: string) => void>(() => {});

/** The mark of a locked song: says what it means, and a click shows the lock in the Locked tab. */
export const LockButton = ({ videoId }: { videoId: string }) => {
    const { t } = useTranslation();
    const openLock = useContext(OpenLockContext);
    return (
        <ActionIcon
            aria-label={t('mubox.cleanup.locks.show')}
            icon="lock"
            iconProps={{ color: 'muted' }}
            onClick={() => openLock(videoId)}
            size="compact-sm"
            tooltip={{ label: t('mubox.cleanup.locks.show') }}
            variant="subtle"
        />
    );
};
