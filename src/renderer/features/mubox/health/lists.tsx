import { closeModal, openModal } from '@mantine/modals';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import i18n from 'i18next';
import { Fragment, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import listStyles from '../library/library.module.css';
import styles from './health.module.css';

import {
    AlbumSplit,
    CleanupCover,
    CleanupLock,
    cleanupQueries,
    DuplicateGroup,
    DuplicateSong,
    HistoryChange,
    HistoryRun,
    joinAlbum,
    removeCleanupLock,
    removeSongLocks,
    setNotDuplicate,
    setNotSameAlbum,
    setSongApart,
    undoCleanup,
    UndoResult,
    useInvalidateCleanup,
} from '/@/renderer/features/mubox/api/cleanup-api';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { openBatchDialog } from '/@/renderer/features/mubox/batch/open-dialogs';
import { MuboxCover } from '/@/renderer/features/mubox/components/mubox-cover';
import { MuboxStateMessage } from '/@/renderer/features/mubox/components/mubox-state-message';
import {
    ChangeRow,
    ChangeTable,
    ChangeText,
    CoverThumb,
} from '/@/renderer/features/mubox/health/change-table';
import { ChoicesItem, choiceTitle } from '/@/renderer/features/mubox/health/choices-list';
import {
    fieldLabel,
    fileName,
    formatDate,
    formatValue,
    invisibleChange,
    namesLine,
    plainValue,
    songName,
    sourceLabel,
} from '/@/renderer/features/mubox/health/format';
import { LockButton } from '/@/renderer/features/mubox/health/lock-button';
import { SongLink } from '/@/renderer/features/mubox/health/song-link';
import { TabRow } from '/@/renderer/features/mubox/health/tab-row';
import { useOpenSong } from '/@/renderer/features/mubox/hooks/use-open-song';
import { searchHistory, searchLocks } from '/@/renderer/features/mubox/lib/history-search';
import { SearchInput } from '/@/renderer/features/shared/components/search-input';
import { formatSizeString } from '/@/renderer/utils/format';
import { Accordion } from '/@/shared/components/accordion/accordion';
import { ActionIcon } from '/@/shared/components/action-icon/action-icon';
import { Badge } from '/@/shared/components/badge/badge';
import { Button } from '/@/shared/components/button/button';
import { Icon } from '/@/shared/components/icon/icon';
import { ConfirmModal } from '/@/shared/components/modal/modal';
import { Spinner } from '/@/shared/components/spinner/spinner';
import { Stack } from '/@/shared/components/stack/stack';
import { Text } from '/@/shared/components/text/text';
import { toast } from '/@/shared/components/toast/toast';

export type QueryState = { error: unknown; isError: boolean; isLoading: boolean };

/** Loading, error and empty states, the same on every list. */
export const ListState = ({
    children,
    empty,
    emptyIcon = 'success',
    emptyTitle,
    query,
}: {
    children: ReactNode;
    empty: boolean;
    emptyIcon?: 'lockOpen' | 'success' | 'user';
    emptyTitle: string;
    query: QueryState;
}) => {
    const { t } = useTranslation();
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
    if (empty) return <MuboxStateMessage icon={emptyIcon} title={t(emptyTitle)} />;
    return <>{children}</>;
};

export const SongLine = ({
    after,
    names,
    sub,
    title,
    videoId,
}: {
    after?: ReactNode;
    names?: (null | string)[];
    sub?: ReactNode;
    title: null | string;
    videoId: string;
}) => (
    <li className={styles.row}>
        <MuboxCover videoId={videoId} />
        <div style={{ minWidth: 0 }}>
            <SongLink names={names} title={title || videoId} videoId={videoId}>
                <span className={`${listStyles.titleText} ${styles.rowTitle}`}>
                    {title || videoId}
                </span>
            </SongLink>
            {sub && <div className={listStyles.sub}>{sub}</div>}
        </div>
        <div className={`${listStyles.badges} ${styles.rowEnd}`}>{after}</div>
    </li>
);

/** A bare list like the Downloader's, under one line that says what it is, with its buttons at the end. */
export const ListGroup = ({
    actions,
    children,
    note,
    title,
}: {
    actions?: ReactNode;
    children: ReactNode;
    note?: string;
    title: string;
}) => (
    <section>
        <div className={styles.listHead}>
            <div className={styles.listHeadText}>
                <Text fw={500}>{title}</Text>
                {note && (
                    <Text isMuted size="sm">
                        {note}
                    </Text>
                )}
            </div>
            {actions && <div className={styles.actions}>{actions}</div>}
        </div>
        <ul className={styles.list}>{children}</ul>
    </section>
);

// --- duplicates ------------------------------------------------------------------------------------------------------

export const formatLength = (seconds?: null | number) =>
    seconds
        ? `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`
        : '';

/** The file's folder and name, which tell two copies with the same title apart. */
const fileOf = (path: string) => path.split(/[\\/]/).slice(-2).join('/');

/** File, size, format, quality and length of one copy: what tells copies apart comes first. */
const copyLine = (song: DuplicateSong) =>
    namesLine([
        fileOf(song.path),
        song.size ? formatSizeString(song.size) : null,
        song.codec,
        song.bitrate ? `${song.bitrate} kbps` : null,
        formatLength(song.duration),
    ]);

/** How long the toast with Undo stays. */
const UNDO_TOAST_MS = 15_000;

/** One group of copies: its songs, best first, then Not a duplicate and Move the others to trash. */
const DuplicateCard = ({ canSplit, group }: { canSplit: boolean; group: DuplicateGroup }) => {
    const { t } = useTranslation();
    const invalidate = useInvalidateCleanup();
    const [busy, setBusy] = useState(false);
    const ids = group.songs.map((s) => s.video_id);
    // with two songs, one that is no duplicate means neither is
    const bySong = canSplit && group.songs.length > 2;
    const others = group.songs
        .filter((s) => s.video_id !== group.keep && !s.locked)
        .map((s) => s.video_id);

    /** Undo of Not a duplicate: the same song or group is listed again. The card may be gone by then. */
    const listAgain = async (song?: DuplicateGroup['songs'][number]) => {
        try {
            if (song) {
                await setSongApart(
                    song.video_id,
                    ids.filter((id) => id !== song.video_id),
                    true,
                );
            } else await setNotDuplicate(ids, true);
            invalidate();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        }
    };

    /** One song, or the whole group. */
    const notDuplicate = async (song?: DuplicateGroup['songs'][number]) => {
        setBusy(true);
        try {
            if (song) {
                await setSongApart(
                    song.video_id,
                    ids.filter((id) => id !== song.video_id),
                );
            } else await setNotDuplicate(ids);
            toast.success({
                action: { label: t('mubox.cleanup.history.undo'), onClick: () => listAgain(song) },
                autoClose: UNDO_TOAST_MS,
                message: song
                    ? t('mubox.cleanup.duplicates.oneDone', {
                          title: songName(
                              { file: fileName(song.path), title: song.title },
                              song.video_id,
                          ),
                      })
                    : t('mubox.cleanup.duplicates.notDuplicateDone'),
            });
            invalidate();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(false);
        }
    };

    return (
        <ListGroup
            actions={
                <>
                    <Button
                        disabled={busy}
                        onClick={() => notDuplicate()}
                        tooltip={{ label: t('mubox.cleanup.duplicates.notDuplicateHelp') }}
                        variant="default"
                    >
                        {t(
                            bySong
                                ? 'mubox.cleanup.duplicates.noneDuplicate'
                                : 'mubox.cleanup.duplicates.notDuplicate',
                        )}
                    </Button>
                    {others.length > 0 && (
                        <Button
                            disabled={busy}
                            leftSection={<Icon icon="delete" />}
                            onClick={() =>
                                openBatchDialog({
                                    actionKey: 'delete',
                                    details: Object.fromEntries(
                                        group.songs.map((s) => [s.video_id, copyLine(s)]),
                                    ),
                                    onDone: invalidate,
                                    selectedIds: others,
                                })
                            }
                            variant="default"
                        >
                            {t('mubox.cleanup.duplicates.trashOthers')}
                        </Button>
                    )}
                </>
            }
            title={t(`mubox.cleanup.duplicates.${group.kind}`)}
        >
            {group.songs.map((song) => (
                <SongLine
                    after={
                        <>
                            {song.video_id === group.keep && (
                                <Badge>{t('mubox.cleanup.duplicates.best')}</Badge>
                            )}
                            {song.complete === false && (
                                <Badge variant="outline">
                                    {t('mubox.cleanup.duplicates.cutOff')}
                                </Badge>
                            )}
                            {song.locked && <LockButton videoId={song.video_id} />}
                            {bySong && (
                                <Button
                                    disabled={busy}
                                    onClick={() => notDuplicate(song)}
                                    size="compact-sm"
                                    tooltip={{ label: t('mubox.cleanup.duplicates.oneHelp') }}
                                    variant="subtle"
                                >
                                    {t('mubox.cleanup.duplicates.notDuplicate')}
                                </Button>
                            )}
                        </>
                    }
                    key={song.video_id}
                    sub={
                        <span className={styles.copyLine}>
                            {namesLine([copyLine(song), song.artist, song.album])}
                        </span>
                    }
                    title={songName(
                        { file: fileName(song.path), title: song.title },
                        song.video_id,
                    )}
                    videoId={song.video_id}
                />
            ))}
        </ListGroup>
    );
};

/** One of the albums Navidrome makes out of a split album: what it shows for it, and the songs it puts there. */
const AlbumPartLine = ({
    part,
    songs,
    split,
}: {
    part: number;
    songs: AlbumSplit['songs'];
    split: AlbumSplit;
}) => {
    const { t } = useTranslation();
    const { values } = songs[0];
    const locked = songs.find((song) => song.locked);
    // the fields a person can tell albums apart by; the MusicBrainz ids that differ mean nothing to them
    const shown = (field: string, fallback: null | string) =>
        (split.differ.includes(field) ? plainValue(values[field], field) : null) || fallback;
    const dated = ['releasedate', 'date'].find((field) => split.differ.includes(field));
    const facts = [
        shown('albumartist', split.albumartist),
        dated && shown(dated, t('mubox.cleanup.missing.year')),
        t('mubox.cleanup.card.songs', { count: songs.length }),
    ].filter(Boolean);
    return (
        <li className={styles.row}>
            <MuboxCover videoId={songs[0].video_id} />
            <div style={{ minWidth: 0 }}>
                <div className={`${listStyles.titleText} ${styles.rowTitle}`}>
                    {part}. {shown('album', split.album) ?? t('mubox.cleanup.noValue')}
                </div>
                <div className={`${listStyles.sub} ${styles.inlineLinks}`}>
                    {facts.join(' · ')}
                    {': '}
                    {songs.map((song, index) => (
                        <Fragment key={song.video_id}>
                            {index > 0 && ', '}
                            <SongLink title={songName(song, song.video_id)} videoId={song.video_id}>
                                {songName(song, song.video_id)}
                            </SongLink>
                        </Fragment>
                    ))}
                </div>
            </div>
            <div className={`${listStyles.badges} ${styles.rowEnd}`}>
                {locked && <LockButton videoId={locked.video_id} />}
            </div>
        </li>
    );
};

/** An album Navidrome shows more than once: each of those albums with its songs, Join and Not the same album. */
const AlbumSplitCard = ({ split }: { split: AlbumSplit }) => {
    const { t } = useTranslation();
    const invalidate = useInvalidateCleanup();
    const [busy, setBusy] = useState(false);
    const ids = split.songs.map((s) => s.video_id);
    const parts = [...new Set(split.songs.map((s) => s.part))].sort((a, b) => a - b);
    const album = split.album || t('mubox.cleanup.noValue');

    const act = async (action: () => Promise<void>) => {
        setBusy(true);
        try {
            await action();
            invalidate();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(false);
        }
    };

    const join = () =>
        act(async () => {
            const result = await joinAlbum(ids);
            if (result.locked.length > 0) {
                toast.warn({
                    message: t('mubox.cleanup.albums.joinedLocked', {
                        album,
                        count: result.locked.length,
                    }),
                });
            } else {
                toast.success({
                    action: {
                        label: t('mubox.cleanup.history.undo'),
                        onClick: () =>
                            act(async () =>
                                showUndoResult(await undoCleanup({ run_id: result.run_id })),
                            ),
                    },
                    autoClose: UNDO_TOAST_MS,
                    message: t('mubox.cleanup.albums.joined', { album }),
                });
            }
        });

    const listAgain = () =>
        act(async () => {
            await setNotSameAlbum(ids, true);
        });

    const notSame = () =>
        act(async () => {
            await setNotSameAlbum(ids);
            toast.success({
                action: { label: t('mubox.cleanup.history.undo'), onClick: listAgain },
                autoClose: UNDO_TOAST_MS,
                message: t('mubox.cleanup.albums.notSameDone'),
            });
        });

    return (
        <ListGroup
            actions={
                <>
                    <Button
                        disabled={busy}
                        onClick={notSame}
                        tooltip={{ label: t('mubox.cleanup.albums.notSameHelp') }}
                        variant="default"
                    >
                        {t('mubox.cleanup.albums.notSame')}
                    </Button>
                    <Button
                        disabled={busy}
                        onClick={join}
                        tooltip={{ label: t('mubox.cleanup.albums.joinHelp') }}
                        variant="default"
                    >
                        {t('mubox.cleanup.albums.join')}
                    </Button>
                </>
            }
            note={t(split.safe ? 'mubox.cleanup.albums.sure' : 'mubox.cleanup.albums.unsure')}
            title={t('mubox.cleanup.albums.split', { album, count: split.parts })}
        >
            {parts.map((part) => (
                <AlbumPartLine
                    key={part}
                    part={part}
                    songs={split.songs.filter((song) => song.part === part)}
                    split={split}
                />
            ))}
        </ListGroup>
    );
};

const DuplicateList = ({
    albums,
    canSplit,
    groups,
    query,
}: {
    albums: AlbumSplit[];
    canSplit: boolean;
    groups: DuplicateGroup[];
    query: QueryState;
}) => (
    <ListState
        empty={groups.length === 0 && albums.length === 0}
        emptyTitle="mubox.cleanup.duplicates.empty"
        query={query}
    >
        <div className={`${styles.page} ${styles.groups}`}>
            {groups.map((group) => (
                <DuplicateCard
                    canSplit={canSplit}
                    group={group}
                    key={group.songs.map((s) => s.video_id).join()}
                />
            ))}
            {albums.map((split) => (
                <AlbumSplitCard key={split.songs.map((s) => s.video_id).join()} split={split} />
            ))}
        </div>
    </ListState>
);

export const DuplicatesSection = () => {
    const query = useQuery(cleanupQueries.duplicates());
    return (
        <DuplicateList
            albums={query.data?.albums ?? []}
            canSplit={!!query.data?.apart}
            groups={query.data?.groups ?? []}
            query={query}
        />
    );
};

// --- history and undo ------------------------------------------------------------------------------------------------

const UNDO_MODAL = 'mubox-cleanup-undo-result';

/** Tells what an undo did; fields changed again since the run are shown with their three values. */
export const showUndoResult = (result: UndoResult) => {
    const t = i18n.t.bind(i18n);
    if (result.done.length) {
        toast.success({ message: t('mubox.cleanup.undo.done', { count: result.done.length }) });
    }
    if (result.blocked.length) {
        toast.warn({ message: t('mubox.cleanup.undo.blocked', { count: result.blocked.length }) });
    }
    if (result.failed.length) {
        toast.error({ message: t('mubox.cleanup.undo.failed', { count: result.failed.length }) });
    }
    if (result.conflicts.length) {
        openModal({
            children: (
                <Stack gap="sm">
                    <Text>{t('mubox.cleanup.undo.conflicts')}</Text>
                    {result.conflicts.map((c) => (
                        <Text key={`${c.video_id}-${c.field}`} size="sm">
                            {t('mubox.cleanup.undo.table', {
                                before: formatValue(c.before),
                                field: fieldLabel(c.field),
                                now: formatValue(c.now),
                                written: formatValue(c.written),
                            })}
                        </Text>
                    ))}
                    <div className={styles.actions}>
                        <Button onClick={() => closeModal(UNDO_MODAL)} variant="filled">
                            {t('common.close')}
                        </Button>
                    </div>
                </Stack>
            ),
            modalId: UNDO_MODAL,
            title: t('mubox.cleanup.undo.conflictTitle'),
        });
    }
};

/** What changed on a song. Of the covers, only the one the song has now has a picture. */
const HistoryChangeRow = ({
    busy,
    change,
    onUndo,
    videoId,
}: {
    busy: boolean;
    change: HistoryChange;
    onUndo: () => void;
    videoId: string;
}) => {
    const { t } = useTranslation();
    const undone = !!change.undone;
    const hidden = invisibleChange(change.old, change.new);
    const source = t('mubox.cleanup.history.source', { source: sourceLabel(change.source) });
    return (
        <ChangeRow
            end={
                undone ? (
                    <Text isMuted size="sm">
                        {t('mubox.cleanup.history.undone')}
                    </Text>
                ) : (
                    <Button disabled={busy} onClick={onUndo} size="compact-sm" variant="subtle">
                        {t('mubox.cleanup.history.undo')}
                    </Button>
                )
            }
            field={change.field}
        >
            {change.field === 'cover' ? (
                <>
                    {change.old && (
                        <CoverThumb
                            change="removed"
                            changeId={change.id}
                            cover={change.old as CleanupCover}
                            live={undone}
                            undone={undone}
                            videoId={videoId}
                        />
                    )}
                    {change.new && (
                        <CoverThumb
                            change="added"
                            cover={change.new as CleanupCover}
                            live={!undone}
                            undone={undone}
                            videoId={videoId}
                        />
                    )}
                </>
            ) : (
                <ChangeText
                    after={plainValue(change.new, change.field)}
                    before={plainValue(change.old, change.field)}
                    undone={undone}
                />
            )}
            <span className={styles.optionMeta}>{hidden ? `${hidden}, ${source}` : source}</span>
        </ChangeRow>
    );
};

type UndoTarget = Parameters<typeof undoCleanup>[0];

const songMessage = (song: HistoryRun['songs'][number]) =>
    i18n.t('mubox.cleanup.history.confirm.song', {
        count: song.changes.filter((c) => !c.undone).length,
        title: songName(song, song.video_id),
    });

const UndoConfirmBody = ({
    message,
    modalId,
    onConfirm,
}: {
    message: string;
    modalId: string;
    onConfirm: () => Promise<void>;
}) => {
    const { t } = useTranslation();
    const [loading, setLoading] = useState(false);

    const run = async () => {
        setLoading(true);
        await onConfirm();
        closeModal(modalId);
    };

    return (
        <ConfirmModal
            labels={{
                cancel: t('mubox.cleanup.history.confirm.cancel'),
                confirm: t('mubox.cleanup.history.undo'),
            }}
            loading={loading}
            onCancel={() => closeModal(modalId)}
            onConfirm={run}
        >
            <div
                style={{ display: 'flex', flexDirection: 'column', gap: 'var(--theme-spacing-sm)' }}
            >
                <Text>{message}</Text>
                <Text isMuted size="sm">
                    {t('mubox.cleanup.history.confirm.note')}
                </Text>
            </div>
        </ConfirmModal>
    );
};

let undoCounter = 0;

/** Asks before an undo writes anything; nothing changes until the user confirms. */
const confirmUndo = (message: string, onConfirm: () => Promise<void>) => {
    const modalId = `mubox-cleanup-undo-${(undoCounter += 1)}`;
    openModal({
        children: <UndoConfirmBody message={message} modalId={modalId} onConfirm={onConfirm} />,
        closeOnClickOutside: false,
        modalId,
        title: i18n.t('mubox.cleanup.history.confirm.title'),
    });
};

interface HistorySongItemProps {
    busy: boolean;
    onUndo: (target: UndoTarget, message: string) => void;
    runId: string;
    song: HistoryRun['songs'][number];
}

/** A song of a run, folded: what changed on it, each with Undo; Undo this song and Open are on its line. */
const HistorySongItem = ({ busy, onUndo, runId, song }: HistorySongItemProps) => {
    const { t } = useTranslation();
    const { open, opening } = useOpenSong();
    const title = songName(song, song.video_id);
    const openSong = () => {
        const names = song.changes
            .filter((c) => c.field === 'title')
            .flatMap((c) => [c.new, c.old])
            .map((value) => (typeof value === 'string' ? value : null));
        void open({ names: [title, ...names], videoId: song.video_id }, title);
    };
    return (
        <Accordion.Item value={song.video_id}>
            <div className={styles.foldLine}>
                <Accordion.Control>
                    <div className={styles.trackLine}>
                        <span className={styles.coverTile}>
                            <MuboxCover videoId={song.video_id} />
                        </span>
                        <div className={styles.headText}>
                            <Text fw={500} truncate>
                                {title}
                            </Text>
                            <Text isMuted size="sm" truncate>
                                {namesLine([
                                    song.artist,
                                    t('mubox.cleanup.card.changes', { count: song.changes.length }),
                                ])}
                            </Text>
                        </div>
                    </div>
                </Accordion.Control>
                <div className={styles.foldActions}>
                    {song.changes.some((c) => !c.undone) && (
                        <Button
                            disabled={busy}
                            onClick={() =>
                                onUndo(
                                    { run_id: runId, video_id: song.video_id },
                                    songMessage(song),
                                )
                            }
                            size="compact-sm"
                            variant="subtle"
                        >
                            {t('mubox.cleanup.history.undoSong')}
                        </Button>
                    )}
                    <ActionIcon
                        aria-label={t('mubox.cleanup.song.open', { title })}
                        icon="goToItem"
                        loading={opening === song.video_id}
                        onClick={openSong}
                        size="compact-sm"
                        tooltip={{ label: t('mubox.cleanup.song.open', { title }) }}
                        variant="subtle"
                    />
                </div>
            </div>
            <Accordion.Panel className={styles.tight}>
                <ChangeTable>
                    {song.changes.map((change) => (
                        <HistoryChangeRow
                            busy={busy}
                            change={change}
                            key={change.id}
                            onUndo={() =>
                                onUndo(
                                    {
                                        field: change.field,
                                        run_id: runId,
                                        video_id: song.video_id,
                                    },
                                    i18n.t('mubox.cleanup.history.confirm.field', {
                                        field: fieldLabel(change.field),
                                        title,
                                    }),
                                )
                            }
                            videoId={song.video_id}
                        />
                    ))}
                </ChangeTable>
            </Accordion.Panel>
        </Accordion.Item>
    );
};

/** A run in History: all of it is undone together, while the search may show only some of its songs. */
const RunItem = ({ run, songs }: { run: HistoryRun; songs: HistoryRun['songs'] }) => {
    const { t } = useTranslation();
    const invalidate = useInvalidateCleanup();
    const [busy, setBusy] = useState(false);
    const count = run.songs.reduce((n, s) => n + s.changes.length, 0);
    const open = run.songs.some((s) => s.changes.some((c) => !c.undone));

    const pending = run.songs.reduce((n, s) => n + s.changes.filter((c) => !c.undone).length, 0);

    const runUndo = async (target: UndoTarget) => {
        setBusy(true);
        try {
            showUndoResult(await undoCleanup(target));
            invalidate();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(false);
        }
    };

    const undo = (target: UndoTarget, message: string) =>
        confirmUndo(message, () => runUndo(target));

    return (
        <Accordion.Item value={run.id}>
            <div className={styles.foldLine} data-tour="health-history">
                <Accordion.Control>
                    <div className={styles.foldLabel}>
                        {t(
                            run.trigger === 'download'
                                ? 'mubox.cleanup.history.downloads'
                                : run.trigger === 'join'
                                  ? 'mubox.cleanup.history.join'
                                  : run.trigger === 'accepted'
                                    ? 'mubox.cleanup.history.accepted'
                                    : 'mubox.cleanup.history.run',
                            { count, date: formatDate(run.started) },
                        )}
                        {pending !== count &&
                            `, ${t('mubox.cleanup.history.left', { count: pending })}`}
                    </div>
                </Accordion.Control>
                {open && (
                    <div className={styles.foldActions}>
                        <Button
                            disabled={busy}
                            leftSection={<Icon icon="undo" />}
                            onClick={() =>
                                undo(
                                    { run_id: run.id },
                                    t(
                                        songs.length < run.songs.length
                                            ? 'mubox.cleanup.history.confirm.runHidden'
                                            : 'mubox.cleanup.history.confirm.run',
                                        { count: pending },
                                    ),
                                )
                            }
                            size="compact-sm"
                            variant="subtle"
                        >
                            {t('mubox.cleanup.history.undoRun')}
                        </Button>
                    </div>
                )}
            </div>
            <Accordion.Panel>
                <Accordion className={styles.fold} multiple>
                    {songs.map((song) => (
                        <HistorySongItem
                            busy={busy}
                            key={song.video_id}
                            onUndo={undo}
                            runId={run.id}
                            song={song}
                        />
                    ))}
                </Accordion>
            </Accordion.Panel>
        </Accordion.Item>
    );
};

export const HistorySection = () => {
    const { t } = useTranslation();
    const [search, setSearch] = useState('');
    // the latest runs to look through; a search looks through every run still kept
    const query = useQuery(cleanupQueries.history(search.trim() !== ''));
    const runs = useMemo(() => query.data?.runs ?? [], [query.data]);
    const shown = useMemo(() => searchHistory(runs, search, fieldLabel), [runs, search]);
    const allChoices = useQuery(cleanupQueries.choices()).data?.items ?? [];
    const wanted = search.trim().toLowerCase();
    const choices = allChoices.filter((c) =>
        [choiceTitle(c), c.album, ...c.songs.flatMap((s) => [s.artist, s.album])].some((text) =>
            (text ?? '').toLowerCase().includes(wanted),
        ),
    );

    return (
        <ListState
            empty={runs.length === 0 && allChoices.length === 0 && !search}
            emptyTitle="mubox.cleanup.history.empty"
            query={query}
        >
            <div className={styles.page}>
                <div className={styles.searchEnd}>
                    <SearchInput
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t('mubox.cleanup.history.search')}
                        value={search}
                    />
                </div>
                {shown.length === 0 && choices.length === 0 ? (
                    <MuboxStateMessage
                        icon="search"
                        title={t('mubox.cleanup.history.noMatch', { search: search.trim() })}
                    />
                ) : (
                    // a new search opens its first run
                    <Accordion
                        className={styles.fold}
                        defaultValue={shown[0]?.run.id}
                        key={search.trim()}
                    >
                        {choices.length > 0 && <ChoicesItem choices={choices} />}
                        {shown.map(({ run, songs }) => (
                            <RunItem key={run.id} run={run} songs={songs} />
                        ))}
                    </Accordion>
                )}
            </div>
        </ListState>
    );
};

// --- locks -----------------------------------------------------------------------------------------------------------

const UNLOCK_MODAL = 'mubox-cleanup-unlock-all';

const LockList = ({
    focus,
    locks: all,
    query,
}: {
    focus: null | string;
    locks: CleanupLock[];
    query: QueryState;
}) => {
    const { t } = useTranslation();
    const invalidate = useInvalidateCleanup();
    const [scope, setScope] = useState('all');
    const [search, setSearch] = useState('');
    const locks = searchLocks(
        all.filter((l) => scope === 'all' || l.scope === scope),
        search,
        fieldLabel,
    );
    // the lock to point at: the song's own, or one of its fields
    const mine = focus ? all.filter((l) => l.video_id === focus) : [];
    const focused = (mine.find((l) => l.scope === 'song') ?? mine[0])?.id;
    const focusRow = useRef<HTMLLIElement>(null);
    useEffect(() => {
        // the page goes to its top when a tab opens; this comes after it
        const frame = requestAnimationFrame(() =>
            focusRow.current?.scrollIntoView({ block: 'center' }),
        );
        return () => cancelAnimationFrame(frame);
    }, [focused]);

    const [busy, setBusy] = useState(false);
    // after an unlock the keyboard goes on with the row that takes its place
    const list = useRef<HTMLUListElement>(null);
    const refocus = useRef<null | { id: number; index: number }>(null);
    useEffect(() => {
        // only once the new list no longer has the unlocked row
        const was = refocus.current;
        if (!was || all.some((l) => l.id === was.id)) return;
        const buttons = list.current?.querySelectorAll<HTMLButtonElement>('button[data-unlock]');
        buttons?.[Math.min(was.index, buttons.length - 1)]?.focus();
        refocus.current = null;
    }, [all]);
    const unlock = async (id: number, wholeSong?: string) => {
        setBusy(true);
        try {
            const result = await (wholeSong ? removeSongLocks(wholeSong) : removeCleanupLock(id));
            refocus.current = { id, index: locks.findIndex((l) => l.id === id) };
            toast.success({
                message: t(
                    result?.looking_again && !result.next_run
                        ? 'mubox.cleanup.locks.unlockedNow'
                        : 'mubox.cleanup.locks.unlocked',
                ),
            });
            invalidate();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(false);
        }
    };
    const locksOf = (videoId: null | string) =>
        videoId ? all.filter((l) => l.video_id === videoId) : [];
    // asks first when it would lift something you locked or typed yourself
    const unlockAll = (lock: CleanupLock, videoId: string, title: string) => {
        const run = () => unlock(lock.id, videoId);
        if (!locksOf(videoId).some((l) => l.reason === 'manual' || l.reason === 'edit')) {
            void run();
            return;
        }
        openModal({
            children: (
                <ConfirmModal
                    labels={{
                        cancel: t('mubox.cleanup.history.confirm.cancel'),
                        confirm: t('mubox.cleanup.locks.unlockAll', {
                            count: locksOf(videoId).length,
                        }),
                    }}
                    onCancel={() => closeModal(UNLOCK_MODAL)}
                    onConfirm={() => {
                        closeModal(UNLOCK_MODAL);
                        void run();
                    }}
                >
                    <Text>{t('mubox.cleanup.locks.unlockAllConfirm', { title })}</Text>
                </ConfirmModal>
            ),
            modalId: UNLOCK_MODAL,
            title: t('mubox.cleanup.locks.unlockAllTitle'),
        });
    };

    return (
        <div className={styles.page}>
            <div className={styles.tabLine}>
                <TabRow
                    data={[
                        { label: t('common.all', { defaultValue: 'All' }), value: 'all' },
                        ...(['song', 'field', 'album', 'artist'] as const).map((s) => ({
                            label: t(`mubox.cleanup.locks.scope.${s}`),
                            value: s,
                        })),
                    ]}
                    onChange={setScope}
                    value={scope}
                />
                {all.length > 0 && (
                    <div className={styles.searchEnd}>
                        <SearchInput
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={t('mubox.cleanup.history.search')}
                            value={search}
                        />
                    </div>
                )}
            </div>
            <ListState
                empty={locks.length === 0 && !search}
                emptyIcon="lockOpen"
                emptyTitle="mubox.cleanup.locks.empty"
                query={query}
            >
                {locks.length === 0 && (
                    <MuboxStateMessage
                        icon="search"
                        title={t('mubox.cleanup.locks.noMatch', { search: search.trim() })}
                    />
                )}
                <ul className={styles.list} ref={list}>
                    {locks.map((lock, index) => {
                        const song = lock.scope === 'song' || lock.scope === 'field';
                        const name = song
                            ? songName(lock.song, lock.video_id ?? '')
                            : lock.display || lock.name;
                        const sub = namesLine([
                            t(`mubox.cleanup.locks.scope.${lock.scope}`) +
                                (lock.field ? `: ${fieldLabel(lock.field)}` : ''),
                            lock.song?.artist,
                            t(`mubox.cleanup.locks.reason.${lock.reason}`),
                        ]);
                        return (
                            <li
                                className={clsx(styles.row, lock.id === focused && styles.rowFocus)}
                                data-tour="health-lock"
                                key={lock.id}
                                ref={lock.id === focused ? focusRow : undefined}
                            >
                                {lock.video_id ? (
                                    <MuboxCover videoId={lock.video_id} />
                                ) : (
                                    <span className={styles.headIcon}>
                                        <Icon
                                            color="muted"
                                            icon={lock.scope === 'artist' ? 'artist' : 'album'}
                                            size="lg"
                                        />
                                    </span>
                                )}
                                <div style={{ minWidth: 0 }}>
                                    {song && lock.video_id ? (
                                        <SongLink
                                            title={name || lock.video_id}
                                            videoId={lock.video_id}
                                        >
                                            <span
                                                className={`${listStyles.titleText} ${styles.rowTitle}`}
                                            >
                                                {name}
                                            </span>
                                        </SongLink>
                                    ) : (
                                        <div
                                            className={`${listStyles.titleText} ${styles.rowTitle}`}
                                        >
                                            {name}
                                        </div>
                                    )}
                                    <div className={listStyles.sub}>{sub}</div>
                                </div>
                                <div className={styles.trackActions}>
                                    {/* once per song, on its first row here */}
                                    {lock.video_id &&
                                        locksOf(lock.video_id).length > 1 &&
                                        locks.findIndex((l) => l.video_id === lock.video_id) ===
                                            index && (
                                            <Button
                                                disabled={busy}
                                                onClick={() =>
                                                    unlockAll(lock, lock.video_id!, name ?? '')
                                                }
                                                size="compact-sm"
                                                variant="subtle"
                                            >
                                                {t('mubox.cleanup.locks.unlockAll', {
                                                    count: locksOf(lock.video_id).length,
                                                })}
                                            </Button>
                                        )}
                                    <Button
                                        data-unlock
                                        disabled={busy}
                                        leftSection={<Icon icon="lockOpen" />}
                                        onClick={() => unlock(lock.id)}
                                        size="compact-sm"
                                        variant="default"
                                    >
                                        {t('mubox.cleanup.locks.unlock')}
                                    </Button>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </ListState>
        </div>
    );
};

/** `focus`: the song whose lock was asked for on another tab. */
export const LockedSection = ({ focus }: { focus: null | string }) => {
    const query = useQuery(cleanupQueries.locks());
    return <LockList focus={focus} locks={query.data?.locks ?? []} query={query} />;
};
