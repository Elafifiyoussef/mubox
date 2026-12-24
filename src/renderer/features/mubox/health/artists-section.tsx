import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './health.module.css';

import { useItemImageUrl } from '/@/renderer/components/item-image/item-image';
import { artistsQueries } from '/@/renderer/features/artists/api/artists-api';
import { useUploadArtistImage } from '/@/renderer/features/artists/mutations/upload-artist-image-mutation';
import {
    ArtistCheckItem,
    checkArtists,
    cleanupQueries,
    fixArtist,
    keepArtist,
    undoArtist,
    useInvalidateCleanup,
} from '/@/renderer/features/mubox/api/cleanup-api';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { MuboxStateMessage } from '/@/renderer/features/mubox/components/mubox-state-message';
import { sourceLabel } from '/@/renderer/features/mubox/health/format';
import { RunProgress } from '/@/renderer/features/mubox/health/run-progress';
import { isSampleMode } from '/@/renderer/features/mubox/health/samples/sample-mode';
import { useFileUrl, usePictureFile } from '/@/renderer/features/mubox/health/use-picture-file';
import { useCurrentServer } from '/@/renderer/store';
import { hasFeature } from '/@/shared/api/utils';
import { Button } from '/@/shared/components/button/button';
import { Icon } from '/@/shared/components/icon/icon';
import { Spinner } from '/@/shared/components/spinner/spinner';
import { Text } from '/@/shared/components/text/text';
import { toast } from '/@/shared/components/toast/toast';
import { Tooltip } from '/@/shared/components/tooltip/tooltip';
import { LibraryItem } from '/@/shared/types/domain-types';
import { ServerFeature } from '/@/shared/types/features-types';

/** An artist's picture, the same size whether there is one or not; what it is shows on hover. */
const Face = ({ label, url }: { label: string; url: null | string | undefined }) => (
    <Tooltip label={label}>
        <span aria-label={label} className={styles.face} role="img">
            {url ? (
                <img alt="" src={url} />
            ) : (
                <Icon color="muted" icon="emptyArtistImage" size="lg" />
            )}
        </span>
    </Tooltip>
);

/** Your own picture after a reload, as Navidrome shows it now (the last check may have seen the old one). */
const NavidromeFace = ({ id, label }: { id: string; label: string }) => {
    const server = useCurrentServer();
    const detail = useQuery(
        artistsQueries.albumArtistDetail({ query: { id }, serverId: server?.id }),
    );
    const url = useItemImageUrl({
        id: detail.data?.imageId || undefined,
        itemType: LibraryItem.ALBUM_ARTIST,
        type: 'header',
    });
    return <Face label={label} url={url} />;
};

/**
 * The place of the new picture: the suggested one or the one you picked, with an upload icon on hover; an
 * upload icon alone when there is none. Picking a file only shows it here: Use these sends it.
 */
const PickFace = ({
    disabled,
    label,
    onPick,
    url,
}: {
    disabled: boolean;
    label: string;
    onPick: () => void;
    url: null | string | undefined;
}) => (
    <Tooltip label={label}>
        <button
            aria-label={label}
            className={`${styles.face} ${styles.pickFace}`}
            disabled={disabled}
            onClick={onPick}
            type="button"
        >
            {url && <img alt="" src={url} />}
            <span className={url ? styles.pickOver : undefined}>
                <Icon icon="uploadImage" size="lg" />
            </span>
        </button>
    </Tooltip>
);

/** One line per artist: the picture Navidrome shows and the one for it, why, and the choice. */
const ArtistLine = ({ item }: { item: ArtistCheckItem }) => {
    const { t } = useTranslation();
    const invalidate = useInvalidateCleanup();
    const [busy, setBusy] = useState(false);
    const { current, navidrome, right, suggested } = item.data;
    const fixed = item.state === 'fixed';
    const picture = fixed ? item.fixed?.image : suggested?.image;

    // your own picture: shown in the row first, sent to Navidrome by Use these
    const server = useCurrentServer();
    const canUpload = isSampleMode() || hasFeature(server, ServerFeature.ARTIST_IMAGE_UPLOAD);
    const uploadImage = useUploadArtistImage({});
    const [own, setOwn] = useState<File | null>(null);
    const ownUrl = useFileUrl(own);
    const chooseFile = usePictureFile(setOwn);

    const act = async (task: () => Promise<unknown>, done: string) => {
        setBusy(true);
        try {
            await task();
            toast.success({ message: done });
            invalidate();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(false);
        }
    };

    const sendOwn = async (file: File) => {
        setBusy(true);
        try {
            // samples are not in Navidrome, and nothing leaves the app while they show
            if (!isSampleMode()) {
                await uploadImage.mutateAsync({
                    apiClientProps: { serverId: server?.id ?? '' },
                    body: { image: new Uint8Array(await file.arrayBuffer()) },
                    query: { id: item.id },
                });
            }
        } catch {
            toast.error({ message: t('mubox.cleanup.artists.uploadFailed') });
            setBusy(false);
            return;
        }
        await act(
            () =>
                fixArtist(item.id, {
                    biography: !!suggested?.biography?.text,
                    image: false,
                    own_image: true,
                }),
            t('mubox.cleanup.artists.uploaded'),
        );
    };

    const suggestedLabel = `${t('mubox.cleanup.cover.suggested')} (${sourceLabel(suggested?.image_source ?? 'deezer')})`;
    const ownImage = fixed && !!item.fixed?.own_image;
    const reason = fixed
        ? ownImage
            ? t('mubox.cleanup.artists.fixedOwnWhy')
            : t('mubox.cleanup.artists.fixedWhy')
        : item.state === 'wrong' && navidrome
          ? t('mubox.cleanup.artists.wrongWhy', {
                fans: navidrome.fans ?? 0,
                name: navidrome.name ?? item.name,
            })
          : t('mubox.cleanup.artists.missingWhy');

    return (
        <li className={`${styles.row} ${styles.artistRow}`}>
            <div className={styles.faces}>
                {!fixed && (
                    <Face label={t('mubox.cleanup.artists.navidromeShows')} url={current.image} />
                )}
                {!fixed && (picture || canUpload) && <Icon color="muted" icon="arrowRight" />}
                {!fixed && canUpload && (
                    <PickFace
                        disabled={busy}
                        label={
                            own
                                ? t('mubox.cleanup.artists.pickOther')
                                : picture
                                  ? `${suggestedLabel}. ${t('mubox.cleanup.artists.pickOwn')}`
                                  : t('mubox.cleanup.artists.pick')
                        }
                        onPick={chooseFile.open}
                        url={ownUrl ?? picture}
                    />
                )}
                {!fixed && !canUpload && picture && <Face label={suggestedLabel} url={picture} />}
                {fixed &&
                    (picture || ownUrl || isSampleMode() || !ownImage ? (
                        <Face
                            label={t('mubox.cleanup.artists.used')}
                            url={picture ?? ownUrl ?? (ownImage ? current.image : null)}
                        />
                    ) : (
                        <NavidromeFace id={item.id} label={t('mubox.cleanup.artists.used')} />
                    ))}
            </div>
            <div style={{ minWidth: 0 }}>
                <Text fw={500} truncate>
                    {item.name}
                    {right?.name && right.name !== item.name ? ` (${right.name})` : ''}
                </Text>
                <Text isMuted size="sm">
                    {reason}
                </Text>
            </div>
            <div className={styles.actions}>
                {fixed ? (
                    <Button
                        disabled={busy}
                        onClick={() =>
                            act(
                                () => undoArtist(item.id),
                                picture || ownImage
                                    ? t('mubox.cleanup.artists.undone')
                                    : t('mubox.cleanup.artists.undoneBiography'),
                            )
                        }
                        size="compact-sm"
                        variant="default"
                    >
                        {t('mubox.cleanup.artists.undo')}
                    </Button>
                ) : (
                    <>
                        <Button
                            disabled={busy}
                            onClick={() =>
                                act(() => keepArtist(item.id), t('mubox.cleanup.artists.kept'))
                            }
                            size="compact-sm"
                            variant="default"
                        >
                            {t('mubox.cleanup.artists.keep')}
                        </Button>
                        <Button
                            disabled={busy || (!own && !picture && !suggested?.biography?.text)}
                            onClick={() =>
                                own
                                    ? sendOwn(own)
                                    : act(
                                          () =>
                                              fixArtist(item.id, { biography: true, image: true }),
                                          t('mubox.cleanup.artists.fixed'),
                                      )
                            }
                            size="compact-sm"
                            variant="filled"
                        >
                            {t('mubox.cleanup.artists.use')}
                        </Button>
                    </>
                )}
            </div>
        </li>
    );
};

/** Artists whose picture or biography in Navidrome belongs to someone else, or is missing. */
export const ArtistsSection = () => {
    const { t } = useTranslation();
    const invalidate = useInvalidateCleanup();
    const query = useQuery(cleanupQueries.artists());
    const [busy, setBusy] = useState(false);
    const status = query.data?.status;
    const items = query.data?.items ?? [];

    // a check that ends with an error says so once, when it ends while you are here
    const seen = useRef<null | number | undefined>(undefined);
    useEffect(() => {
        if (!status || status.running) return;
        const finished = status.finished ?? null;
        if (seen.current !== undefined && finished !== seen.current && status.error) {
            toast.error({ message: t('mubox.cleanup.artists.checkFailed') });
        }
        seen.current = finished;
    }, [status, t]);

    const start = async () => {
        setBusy(true);
        try {
            await checkArtists();
            invalidate();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(false);
        }
    };

    if (query.isLoading) return <Spinner container />;
    if (query.isError) {
        return (
            <MuboxStateMessage
                description={getMuboxErrorMessage(query.error)}
                icon="wifiOff"
                title={t('mubox.status.unreachable')}
            />
        );
    }

    return (
        <div className={styles.page}>
            <div className={`${styles.actions} ${styles.aboveList}`}>
                <Text isMuted size="sm" style={{ flex: 1 }}>
                    {t('mubox.cleanup.artists.help')}
                </Text>
                <Button
                    disabled={busy || status?.running}
                    leftSection={<Icon icon="refresh" />}
                    onClick={start}
                    variant="default"
                >
                    {t('mubox.cleanup.artists.check')}
                </Button>
            </div>
            {status?.running && (
                <RunProgress
                    current={status.current}
                    done={status.done ?? 0}
                    total={status.total ?? 0}
                />
            )}
            {items.length === 0 &&
            !status?.running &&
            !status?.finished &&
            !status?.last_checked ? (
                <MuboxStateMessage
                    description={t('mubox.cleanup.artists.emptyHelp')}
                    icon="refresh"
                    title={t('mubox.cleanup.artists.notChecked')}
                />
            ) : items.length === 0 ? (
                <MuboxStateMessage
                    description={t('mubox.cleanup.artists.emptyHelp')}
                    icon="success"
                    title={t('mubox.cleanup.artists.empty')}
                />
            ) : (
                <ul className={styles.list}>
                    {items.map((item) => (
                        <ArtistLine item={item} key={item.id} />
                    ))}
                </ul>
            )}
        </div>
    );
};
