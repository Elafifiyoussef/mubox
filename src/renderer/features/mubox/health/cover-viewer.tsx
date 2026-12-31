import { closeModal, openModal } from '@mantine/modals';
import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './health.module.css';

import { useMuboxCoverSrc } from '/@/renderer/features/mubox/hooks/use-mubox-cover';
import { Center } from '/@/shared/components/center/center';
import { Spinner } from '/@/shared/components/spinner/spinner';

const COVER_MODAL = 'mubox-cleanup-cover';

const FullImage = ({ src }: { src: string }) => (
    <img alt="" className={styles.fullCover} src={src} />
);

/** The song's own cover in full size: the thumbnail is a small copy of it. */
const FullSongCover = ({ videoId }: { videoId: string }) => {
    const { src } = useMuboxCoverSrc(videoId);
    return src ? <FullImage src={src} /> : <Spinner container />;
};

/** The same full-screen view as a click on an album's cover in the library; a click closes it. */
const openCover = (children: ReactNode) =>
    openModal({
        children: (
            <Center className={styles.fullCoverBox} onClick={() => closeModal(COVER_MODAL)}>
                {children}
            </Center>
        ),
        fullScreen: true,
        modalId: COVER_MODAL,
    });

/** A small cover that opens in full: a picture's link, or the cover the song has now. */
export const CoverButton = ({
    children,
    src,
    videoId,
}: {
    children: ReactNode;
    src?: string;
    videoId?: string;
}) => {
    const { t } = useTranslation();
    return (
        <button
            aria-label={t('mubox.cleanup.cover.view')}
            className={styles.coverButton}
            onClick={() =>
                openCover(
                    src ? <FullImage src={src} /> : videoId && <FullSongCover videoId={videoId} />,
                )
            }
            title={t('mubox.cleanup.cover.view')}
            type="button"
        >
            {children}
        </button>
    );
};
