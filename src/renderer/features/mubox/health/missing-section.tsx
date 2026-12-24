import { closeModal, openModal } from '@mantine/modals';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import coverStyles from '../components/mubox-cover.module.css';
import listStyles from '../library/library.module.css';
import styles from './health.module.css';

import {
    AlbumMissing,
    AlbumMissingTrack,
    answerMissing,
    cleanupQueries,
    resetMissingAnswers,
    useInvalidateCleanup,
} from '/@/renderer/features/mubox/api/cleanup-api';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { MuboxCover } from '/@/renderer/features/mubox/components/mubox-cover';
import { namesLine, songName } from '/@/renderer/features/mubox/health/format';
import {
    formatLength,
    ListGroup,
    ListState,
    SongLine,
} from '/@/renderer/features/mubox/health/lists';
import { SongLink } from '/@/renderer/features/mubox/health/song-link';
import { Accordion } from '/@/shared/components/accordion/accordion';
import { ActionIcon } from '/@/shared/components/action-icon/action-icon';
import { Badge } from '/@/shared/components/badge/badge';
import { Button } from '/@/shared/components/button/button';
import { DropdownMenu } from '/@/shared/components/dropdown-menu/dropdown-menu';
import { Icon } from '/@/shared/components/icon/icon';
import { ConfirmModal } from '/@/shared/components/modal/modal';
import { ScrollArea } from '/@/shared/components/scroll-area/scroll-area';
import { Spinner } from '/@/shared/components/spinner/spinner';
import { Stack } from '/@/shared/components/stack/stack';
import { TextInput } from '/@/shared/components/text-input/text-input';
import { Text } from '/@/shared/components/text/text';
import { toast } from '/@/shared/components/toast/toast';
import { useDebouncedValue } from '/@/shared/hooks/use-debounced-value';

const youtubeSearch = (...words: (null | string)[]) =>
    `https://www.youtube.com/results?search_query=${encodeURIComponent(words.filter(Boolean).join(' '))}`;

const PICK_MODAL = 'mubox-cleanup-missing-pick';

/** Finds the song in your library that is the missing one; a click on it is the answer. */
const PickSong = ({ onPick, title }: { onPick: (videoId: string) => void; title: string }) => {
    const { t } = useTranslation();
    const [search, setSearch] = useState(title);
    const [asked] = useDebouncedValue(search.trim(), 250);
    const query = useQuery(cleanupQueries.songSearch(asked ?? ''));
    const songs = query.data?.items ?? [];
    return (
        <Stack gap="md">
            <TextInput
                data-autofocus
                label={t('mubox.cleanup.albumMissing.pickHelp')}
                onChange={(e) => setSearch(e.target.value)}
                value={search}
            />
            <ScrollArea style={{ height: '20rem' }}>
                {query.isLoading ? (
                    <Spinner container />
                ) : songs.length === 0 ? (
                    <Text isMuted>
                        {query.isError
                            ? getMuboxErrorMessage(query.error)
                            : t('mubox.cleanup.albumMissing.pickNone')}
                    </Text>
                ) : (
                    <ul className={styles.list}>
                        {songs.map((song) => (
                            <li key={song.video_id}>
                                <button
                                    className={`${styles.row} ${styles.pickSong}`}
                                    onClick={() => {
                                        closeModal(PICK_MODAL);
                                        onPick(song.video_id);
                                    }}
                                    type="button"
                                >
                                    <MuboxCover videoId={song.video_id} />
                                    <span className={styles.headText}>
                                        <Text fw={500} truncate>
                                            {songName(song, song.video_id)}
                                        </Text>
                                        <Text isMuted size="sm" truncate>
                                            {namesLine([song.artist, song.album])}
                                        </Text>
                                    </span>
                                    <Text isMuted size="sm">
                                        {formatLength(song.duration)}
                                    </Text>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </ScrollArea>
        </Stack>
    );
};

/** The matched release's front cover; an album icon under it shows until it loads, and when it has none. */
const AlbumCover = ({ album }: { album: AlbumMissing }) => {
    const [failed, setFailed] = useState(false);
    return (
        <span aria-hidden="true" className={`${coverStyles.cover} ${styles.coverBehind}`}>
            <Icon color="muted" icon="album" size="lg" />
            {!failed && (
                <img
                    alt=""
                    decoding="async"
                    loading="lazy"
                    onError={() => setFailed(true)}
                    src={
                        album.cover ??
                        `https://coverartarchive.org/release/${album.release}/front-250`
                    }
                />
            )}
        </span>
    );
};

interface MissingTrackProps {
    album: AlbumMissing;
    /** The backend keeps answers; an older one only lists. */
    canAnswer: boolean;
    track: AlbumMissingTrack;
}

/**
 * A missing track: look it up on YouTube, or answer it. Once it is in the library the cleanup recognizes it and it
 * leaves the list; the answers are for what the cleanup can't recognize, and for what you don't want.
 */
const MissingTrack = ({ album, canAnswer, track }: MissingTrackProps) => {
    const { t } = useTranslation();
    const invalidate = useInvalidateCleanup();
    const [busy, setBusy] = useState(false);
    const title = track.title ?? '';
    const found = track.owned ?? track.waiting;

    const answer = async (videoId?: string) => {
        setBusy(true);
        try {
            await answerMissing({
                answer: videoId ? 'have' : 'hide',
                recording: track.recording,
                release: album.release,
                video_id: videoId,
            });
            toast.success({
                message: t(
                    videoId
                        ? 'mubox.cleanup.albumMissing.haveDone'
                        : 'mubox.cleanup.albumMissing.hideDone',
                    { title },
                ),
            });
            invalidate();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(false);
        }
    };

    const pick = () =>
        openModal({
            children: <PickSong onPick={(videoId) => void answer(videoId)} title={title} />,
            modalId: PICK_MODAL,
            title: t('mubox.cleanup.albumMissing.pickTitle', { title }),
        });

    return (
        <li className={`${styles.row} ${styles.trackRow}`}>
            <Text isMuted size="sm">
                {track.track ?? '-'}
            </Text>
            <div style={{ minWidth: 0 }}>
                <div className={`${listStyles.titleText} ${styles.rowTitle}`}>{track.title}</div>
                {found && (
                    <div className={listStyles.sub}>
                        <SongLink title={songName(found, found.video_id)} videoId={found.video_id}>
                            {track.owned
                                ? t('mubox.cleanup.albumMissing.owned', {
                                      album: found.album ?? '',
                                      title: found.title ?? '',
                                  })
                                : t('mubox.cleanup.albumMissing.waiting')}
                        </SongLink>
                    </div>
                )}
            </div>
            <Text className={styles.trackLength} isMuted size="sm">
                {formatLength(track.length)}
            </Text>
            <div className={styles.trackActions}>
                {!found && (
                    <ActionIcon
                        aria-label={t('mubox.cleanup.albumMissing.search')}
                        component="a"
                        href={youtubeSearch(track.title, album.title)}
                        icon="brandYouTube"
                        iconProps={{ size: 'xl' }}
                        rel="noopener noreferrer"
                        target="_blank"
                        tooltip={{ label: t('mubox.cleanup.albumMissing.search') }}
                        variant="subtle"
                    />
                )}
                {canAnswer && (
                    <DropdownMenu position="bottom-end" returnFocus={false}>
                        <DropdownMenu.Target>
                            <ActionIcon
                                aria-label={t('mubox.cleanup.albumMissing.more', { title })}
                                disabled={busy}
                                icon="ellipsisHorizontal"
                                variant="subtle"
                            />
                        </DropdownMenu.Target>
                        <DropdownMenu.Dropdown>
                            {found && (
                                <DropdownMenu.Item
                                    leftSection={<Icon icon="check" />}
                                    onClick={() => answer(found.video_id)}
                                >
                                    {t(
                                        track.owned
                                            ? 'mubox.cleanup.albumMissing.fine'
                                            : 'mubox.cleanup.albumMissing.thisOne',
                                    )}
                                </DropdownMenu.Item>
                            )}
                            {!track.owned && (
                                <DropdownMenu.Item
                                    leftSection={<Icon icon="search" />}
                                    onClick={pick}
                                >
                                    {t('mubox.cleanup.albumMissing.pick')}
                                </DropdownMenu.Item>
                            )}
                            <DropdownMenu.Item
                                leftSection={<Icon icon="x" />}
                                onClick={() => answer()}
                            >
                                {t('mubox.cleanup.albumMissing.hide')}
                            </DropdownMenu.Item>
                        </DropdownMenu.Dropdown>
                    </DropdownMenu>
                )}
            </div>
        </li>
    );
};

/** An album you don't have every track of, folded: the tracks you miss. */
const AlbumMissingItem = ({ album, canAnswer }: { album: AlbumMissing; canAnswer: boolean }) => {
    const { t } = useTranslation();
    return (
        <Accordion.Item value={album.release}>
            <Accordion.Control>
                <div className={styles.trackLine}>
                    <AlbumCover album={album} />
                    <div className={styles.headText}>
                        <Text fw={500} truncate>
                            {album.title}
                        </Text>
                        <Text isMuted size="sm" truncate>
                            {t('mubox.cleanup.albumMissing.have', {
                                have: album.have,
                                tracks: album.tracks,
                            })}
                        </Text>
                    </div>
                </div>
            </Accordion.Control>
            <Accordion.Panel>
                <ul className={styles.list}>
                    {album.missing.map((track) => (
                        <MissingTrack
                            album={album}
                            canAnswer={canAnswer}
                            key={track.recording}
                            track={track}
                        />
                    ))}
                </ul>
            </Accordion.Panel>
        </Accordion.Item>
    );
};

const RESET_MODAL = 'mubox-missing-reset';

/** Lists again every missing song you matched by hand or hid. */
const ResetAnswers = ({ count }: { count: number }) => {
    const { t } = useTranslation();
    const invalidate = useInvalidateCleanup();
    const [busy, setBusy] = useState(false);
    const reset = async () => {
        setBusy(true);
        try {
            await resetMissingAnswers();
            invalidate();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(false);
        }
    };
    const confirmReset = () => {
        let done = false;
        openModal({
            children: (
                <ConfirmModal
                    labels={{
                        cancel: t('mubox.cleanup.history.confirm.cancel'),
                        confirm: t('mubox.cleanup.albumMissing.reset', { count }),
                    }}
                    onCancel={() => closeModal(RESET_MODAL)}
                    onConfirm={() => {
                        if (done) return;
                        done = true;
                        closeModal(RESET_MODAL);
                        void reset();
                    }}
                >
                    <Text>{t('mubox.cleanup.albumMissing.resetConfirm', { count })}</Text>
                </ConfirmModal>
            ),
            closeOnClickOutside: false,
            modalId: RESET_MODAL,
            title: t('mubox.cleanup.albumMissing.reset', { count }),
        });
    };
    return (
        <Button
            disabled={busy}
            leftSection={<Icon icon="undo" />}
            onClick={confirmReset}
            tooltip={{ label: t('mubox.cleanup.albumMissing.resetHelp') }}
            variant="default"
        >
            {t('mubox.cleanup.albumMissing.reset', { count })}
        </Button>
    );
};

export const MissingSection = () => {
    const { t } = useTranslation();
    const query = useQuery(cleanupQueries.missing());
    const missing = useQuery(cleanupQueries.albumMissing());
    const items = query.data?.items ?? [];
    const albums = missing.data?.albums ?? [];
    const answered = missing.data?.answered;

    return (
        <ListState
            empty={items.length === 0 && albums.length === 0 && !answered}
            emptyTitle="mubox.cleanup.missing.empty"
            query={query}
        >
            <div className={`${styles.page} ${styles.groups}`}>
                {(albums.length > 0 || !!answered) && (
                    <section>
                        <div className={styles.listHead}>
                            <div className={styles.listHeadText}>
                                <Text fw={500}>{t('mubox.cleanup.albumMissing.title')}</Text>
                                <Text isMuted size="sm">
                                    {t(
                                        albums.length > 0
                                            ? 'mubox.cleanup.albumMissing.help'
                                            : 'mubox.cleanup.albumMissing.allAnswered',
                                    )}
                                </Text>
                            </div>
                            {!!answered && <ResetAnswers count={answered} />}
                        </div>
                        <Accordion className={styles.fold} multiple>
                            {albums.map((album) => (
                                <AlbumMissingItem
                                    album={album}
                                    canAnswer={answered !== undefined}
                                    key={album.release}
                                />
                            ))}
                        </Accordion>
                    </section>
                )}
                {items.length > 0 && (
                    <ListGroup title={t('mubox.cleanup.missing.title')}>
                        {items.map((item) => (
                            <SongLine
                                after={item.missing.map((m) => (
                                    <Badge key={m} variant="outline">
                                        {t(`mubox.cleanup.missing.${m}`)}
                                    </Badge>
                                ))}
                                key={item.video_id}
                                sub={namesLine([item.artist, item.album])}
                                title={songName(item, item.video_id)}
                                videoId={item.video_id}
                            />
                        ))}
                    </ListGroup>
                )}
            </div>
        </ListState>
    );
};
