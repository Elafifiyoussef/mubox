import { useQuery } from '@tanstack/react-query';
import {
    createContext,
    memo,
    MouseEvent,
    ReactNode,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import styles from './downloader.module.css';

import cardStyles from '/@/renderer/components/item-card/item-card.module.css';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import {
    muboxQueries,
    useFindAction,
    useFindsAction,
    useJobAction,
    useJobsBulkAction,
    useQueuePause,
    useSkipChecks,
    useUnskipChecks,
    useWrongSong,
} from '/@/renderer/features/mubox/api/mubox-api';
import { Find, FindState, Job, JobState } from '/@/renderer/features/mubox/api/types';
import { MuboxCover, YoutubeCover } from '/@/renderer/features/mubox/components/mubox-cover';
import {
    ActivityToolbar,
    ListFoot,
    MenuItems,
    ToolbarAction,
} from '/@/renderer/features/mubox/downloader/activity-toolbar';
import { BatchRing } from '/@/renderer/features/mubox/downloader/batch-ring';
import { openChooseSongDialog } from '/@/renderer/features/mubox/downloader/choose-song-dialog';
import { openConfirmDialog } from '/@/renderer/features/mubox/downloader/confirm-dialog';
import { useDownloaderStore } from '/@/renderer/features/mubox/downloader/downloader-state.store';
import { useDownloaderViewStore } from '/@/renderer/features/mubox/downloader/downloader-view.store';
import { formatDuration } from '/@/renderer/features/mubox/downloader/format-duration';
import { useRecentClearStore } from '/@/renderer/features/mubox/downloader/recent-clear.store';
import { MarkKind, StatusMark } from '/@/renderer/features/mubox/downloader/status-mark';
import { CheckedItem } from '/@/renderer/features/mubox/downloader/types';
import { useEta } from '/@/renderer/features/mubox/downloader/use-eta';
import { useOpenInLibrary } from '/@/renderer/features/mubox/downloader/use-open-in-library';
import { openWrongSongDialog } from '/@/renderer/features/mubox/downloader/wrong-song-dialog';
import { useMuboxAccess } from '/@/renderer/features/mubox/hooks/use-mubox-access';
import { COVER_THUMB, useMuboxCoverSrc } from '/@/renderer/features/mubox/hooks/use-mubox-cover';
import {
    ActivityItem,
    activityItems,
    alreadyOwned,
    failReason,
    filterItems,
    foundItems,
    isFinished,
    itemSources,
    keepSame,
    pickAllFound,
    pickFound,
    recentItems,
    removeFound,
    shortError,
    sortItems,
} from '/@/renderer/features/mubox/lib/activity-items';
import { batchStart, recentClearMark } from '/@/renderer/features/mubox/lib/queue';
import { AppRoute } from '/@/renderer/router/routes';
import { ActionIcon } from '/@/shared/components/action-icon/action-icon';
import { Button } from '/@/shared/components/button/button';
import { Checkbox } from '/@/shared/components/checkbox/checkbox';
import { DropdownMenu } from '/@/shared/components/dropdown-menu/dropdown-menu';
import { AppIconSelection, Icon, IconColor } from '/@/shared/components/icon/icon';
import { Spinner } from '/@/shared/components/spinner/spinner';
import { TextScrolling } from '/@/shared/components/text-scrolling/text-scrolling';
import { Text } from '/@/shared/components/text/text';
import { toast } from '/@/shared/components/toast/toast';
import { Tooltip } from '/@/shared/components/tooltip/tooltip';

/** A download's state, or a Spotify song waiting for the user to choose its YouTube result. */
type RowState = 'needs_check' | JobState;

const STATE_ICON: Record<RowState, { color: IconColor; icon: AppIconSelection; spin?: boolean }> = {
    canceled: { color: 'muted', icon: 'circleSlash' },
    done: { color: 'success', icon: 'success' },
    failed: { color: 'error', icon: 'xCircle' },
    needs_check: { color: 'warn', icon: 'warn' },
    queued: { color: 'muted', icon: 'duration' },
    running: { color: 'info', icon: 'spinner', spin: true },
    skipped: { color: 'info', icon: 'info' },
};

// The track on YouTube Music (works for any video id). Files only carry YOUTUBE_ID; the link is rebuilt from it.
const trackUrl = (id: string) => `https://music.youtube.com/watch?v=${encodeURIComponent(id)}`;

const jobTitle = (job: Job) => job.video_title || job.title || job.video_id;

// The title and the line under it are one line each: a long one scrolls by itself (Feishin's own
// auto-scrolling text, the one the full screen player uses) instead of wrapping.
const SCROLL = { gap: 32, pause: 3, speed: 40 };

/** One line under a title: muted (red for an error), or plain with muted = false. */
const Line = ({
    children,
    error,
    muted = true,
    title,
}: {
    children: string;
    error?: boolean;
    muted?: boolean;
    title?: string;
}) => (
    <div className={styles.line} title={title}>
        <TextScrolling
            isMuted={muted && !error}
            size="sm"
            style={error ? { color: 'var(--theme-colors-state-error)' } : undefined}
            {...SCROLL}
        >
            {children}
        </TextScrolling>
    </div>
);

const MetaLine = ({ parts }: { parts: (false | null | string | undefined)[] }) => {
    const text = parts.filter((part): part is string => Boolean(part)).join(' · ');
    if (!text) return null;
    return <Line>{text}</Line>;
};

const TitleLink = ({ job }: { job: Job }) => (
    <a
        className={`${styles.line} ${styles.titleLink}`}
        href={trackUrl(job.video_id)}
        rel="noopener noreferrer"
        target="_blank"
        title={jobTitle(job)}
    >
        <TextScrolling fw={500} size="md" {...SCROLL}>
            {jobTitle(job)}
        </TextScrolling>
    </a>
);

/** A downloaded song's name opens it in the library (its album, with the song selected), not on YouTube. */
const LibraryLink = ({ job }: { job: Job }) => {
    const { t } = useTranslation();
    const { open, opening } = useOpenInLibrary();
    const title = jobTitle(job);

    return (
        <button
            aria-busy={opening === job.id || undefined}
            className={`${styles.line} ${styles.titleLink} ${styles.titleButton}`}
            onClick={() => void open(job, title)}
            title={t('mubox.downloader.activity.openInLibrary', { title })}
            type="button"
        >
            <TextScrolling fw={500} size="md" {...SCROLL}>
                {title}
            </TextScrolling>
        </button>
    );
};

interface RowDetail {
    label: string;
    value: string;
}

/**
 * One waiting, running or failed item of the activity panel: state icon, the title, and what is happening to
 * it. Who, from where and the like open with the arrow, before the one action the item allows. A download
 * and a Spotify song being found on YouTube Music (ADR-0014) both use it, so they look and act the same.
 */
const ActivityRow = ({
    action,
    details,
    error,
    state,
    status,
    title,
}: {
    action?: { label: string; loading: boolean; onClick: () => void };
    details: RowDetail[];
    error: boolean;
    state: RowState;
    status: string;
    title: ReactNode;
}) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const mark = STATE_ICON[state];

    return (
        // the same stacked row as a playlist in the check results: the header, then what opens under it
        <div className={`${styles.row} ${styles.playlistRow}`}>
            <div className={styles.rowHead}>
                <span
                    aria-label={t(`mubox.downloader.activity.states.${state}`)}
                    className={styles.rowLead}
                    role="img"
                >
                    <Icon
                        animate={mark.spin ? 'spin' : undefined}
                        color={mark.color}
                        icon={mark.icon}
                    />
                </span>
                <div className={styles.body}>
                    {title}
                    <Line error={error} title={status}>
                        {status}
                    </Line>
                </div>
                <div className={styles.actions}>
                    {details.length > 0 && (
                        <Button
                            aria-expanded={open}
                            aria-label={t(
                                open
                                    ? 'mubox.downloader.activity.actions.hideDetails'
                                    : 'mubox.downloader.activity.actions.showDetails',
                            )}
                            className={styles.button}
                            onClick={() => setOpen(!open)}
                            size="compact-sm"
                            variant="default"
                        >
                            <Icon icon={open ? 'arrowUpS' : 'arrowDownS'} />
                        </Button>
                    )}
                    {/* a row with no action has nothing here: the arrow moves to the right edge */}
                    {action && (
                        <div className={styles.rowAction}>
                            <Button
                                className={styles.button}
                                fullWidth
                                loading={action.loading}
                                onClick={action.onClick}
                                size="compact-sm"
                                variant="default"
                            >
                                {action.label}
                            </Button>
                        </div>
                    )}
                </div>
            </div>
            {open && (
                <ul className={`${styles.entries} ${styles.details}`}>
                    {details.map((detail) => (
                        <li className={styles.entry} key={detail.label}>
                            <Text isMuted size="sm">
                                {detail.label}
                            </Text>
                            <div className={styles.body}>
                                <Line muted={false}>{detail.value}</Line>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

const withValue = (details: { label: string; value: null | string | undefined }[]) =>
    details.filter((detail): detail is RowDetail => Boolean(detail.value));

/** A download that is waiting, running or failed. */
const ActiveRow = memo(({ job }: { job: Job }) => {
    const { t } = useTranslation();
    const action = useJobAction();

    const status =
        job.state === 'failed'
            ? shortError(job.error, t('mubox.downloader.activity.networkError')) ||
              t('mubox.downloader.activity.note.failed')
            : job.state === 'running'
              ? t('mubox.downloader.activity.note.downloading')
              : job.state === 'canceled'
                ? t('mubox.downloader.activity.note.canceled')
                : job.follows_other
                  ? t('mubox.downloader.activity.note.followsOther')
                  : t('mubox.downloader.activity.note.waiting');

    const details = withValue([
        { label: t('mubox.downloader.activity.detail.uploader'), value: job.uploader },
        {
            label: t('mubox.downloader.activity.detail.playlist'),
            value: job.playlist_title
                ? `${job.playlist_title}${job.position ? ` #${job.position}` : ''}`
                : '',
        },
    ]);

    const verb =
        job.state === 'failed' || job.state === 'canceled'
            ? 'retry'
            : job.state === 'queued'
              ? 'cancel'
              : null;

    return (
        <ActivityRow
            action={
                verb
                    ? {
                          label: t(`mubox.downloader.activity.actions.${verb}`),
                          loading: action.isPending,
                          onClick: () =>
                              action.mutate(
                                  { action: verb, id: job.id },
                                  {
                                      onError: (error) =>
                                          toast.error({ message: getMuboxErrorMessage(error) }),
                                  },
                              ),
                      }
                    : undefined
            }
            details={details}
            error={job.state === 'failed'}
            state={job.state}
            status={status}
            title={<TitleLink job={job} />}
        />
    );
});

/** How a Spotify song being found shows: as the download state it stands for. */
const FIND_STATE: Record<FindState, RowState> = {
    canceled: 'canceled',
    failed: 'failed',
    found: 'done',
    needs_check: 'needs_check',
    not_found: 'failed',
    queued: 'queued',
    running: 'running',
};

/**
 * A Spotify song that is waiting to be found on YouTube, being searched for, waiting for the user to choose
 * the right result, or was not found. Once found it is an ordinary download and shows as one. Its title has no
 * link: there is no video yet.
 */
const FindRow = memo(({ find }: { find: Find }) => {
    const { t } = useTranslation();
    const action = useFindAction();

    const status =
        find.state === 'needs_check'
            ? find.note || t('mubox.downloader.activity.note.needsCheck')
            : find.state === 'not_found'
              ? t('mubox.downloader.activity.note.notFound')
              : find.state === 'failed'
                ? shortError(find.note, t('mubox.downloader.activity.networkError')) ||
                  t('mubox.downloader.activity.note.failed')
                : find.state === 'running'
                  ? t('mubox.downloader.activity.note.finding')
                  : find.state === 'canceled'
                    ? t('mubox.downloader.activity.note.canceled')
                    : t('mubox.downloader.activity.note.toFind');

    const details = withValue([
        { label: t('mubox.downloader.activity.detail.artists'), value: find.artists },
        {
            label: t('mubox.downloader.activity.detail.length'),
            value: formatDuration(find.duration),
        },
        {
            label: t('mubox.downloader.activity.detail.spotify'),
            value: find.source_title
                ? `${find.source_title}${find.position ? ` #${find.position}` : ''}`
                : '',
        },
        // the closest result on YouTube or YouTube Music, when it needs a check
        {
            label: t('mubox.downloader.activity.detail.youtubeMusic'),
            value: find.state === 'needs_check' ? find.yt_title : null,
        },
    ]);

    const verb =
        find.state === 'not_found' || find.state === 'failed' || find.state === 'canceled'
            ? 'retry'
            : find.state === 'queued'
              ? 'cancel'
              : null;

    return (
        <ActivityRow
            action={
                find.state === 'needs_check'
                    ? {
                          label: t('mubox.downloader.activity.actions.choose'),
                          loading: false,
                          onClick: () => openChooseSongDialog(find),
                      }
                    : verb
                      ? {
                            label: t(`mubox.downloader.activity.actions.${verb}`),
                            loading: action.isPending,
                            onClick: () =>
                                action.mutate(
                                    { action: verb, id: find.id },
                                    {
                                        onError: (error) =>
                                            toast.error({ message: getMuboxErrorMessage(error) }),
                                    },
                                ),
                        }
                      : undefined
            }
            details={details}
            error={FIND_STATE[find.state] === 'failed'}
            state={FIND_STATE[find.state]}
            status={status}
            title={
                <div className={styles.line} title={find.title}>
                    <TextScrolling fw={500} size="md" {...SCROLL}>
                        {find.title}
                    </TextScrolling>
                </div>
            }
        />
    );
});

const formatRelative = (updatedSeconds: number, locale: string) => {
    const diff = Math.round(updatedSeconds - Date.now() / 1000); // negative: in the past
    const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
    const abs = Math.abs(diff);

    if (abs < 60) return formatter.format(Math.min(diff, 0), 'second');
    if (abs < 3600) return formatter.format(Math.round(diff / 60), 'minute');
    if (abs < 86400) return formatter.format(Math.round(diff / 3600), 'hour');
    return formatter.format(Math.round(diff / 86400), 'day');
};

/**
 * A finished download (or a copy): cover, title, who and when. A song found from Spotify can be marked as the
 * wrong song (admins only, as every delete): it goes to the Trash and the Spotify song waits for another choice.
 */
const RecentRow = memo(
    ({ canDelete, job, locale }: { canDelete: boolean; job: Job; locale: string }) => {
        const { t } = useTranslation();
        const notThisSong = useNotThisSong();
        // a copy says where it went; a song already in the library says so, without its file's path
        const copyNote =
            job.state !== 'skipped'
                ? null
                : (job.error ?? '').startsWith('Already in library:')
                  ? t('mubox.downloader.activity.alreadyInLibrary')
                  : (job.error ?? '').replace('Already in library · a', 'A');

        return (
            <div className={styles.row}>
                <MuboxCover videoId={job.video_id} />
                <div className={styles.body}>
                    {job.library_path ? <LibraryLink job={job} /> : <TitleLink job={job} />}
                    <MetaLine
                        parts={[job.uploader, formatRelative(job.updated, locale), copyNote]}
                    />
                </div>
                {canDelete && job.state === 'done' && Boolean(job.find_id) && (
                    <div className={styles.actions}>
                        <Button
                            className={styles.button}
                            onClick={() => openWrongSongDialog(job.id, jobTitle(job))}
                            size="compact-sm"
                            variant="default"
                        >
                            {t('mubox.downloader.activity.actions.wrongSong')}
                        </Button>
                    </div>
                )}
                {job.state === 'skipped' && Boolean(job.find_id) && (
                    <div className={styles.actions}>
                        <Button
                            className={styles.button}
                            loading={notThisSong.isPending}
                            onClick={() => notThisSong.run(job.id, jobTitle(job))}
                            size="compact-sm"
                            variant="default"
                        >
                            {t('mubox.downloader.activity.actions.notThisSong')}
                        </Button>
                    </div>
                )}
            </div>
        );
    },
);

/**
 * A Spotify song that was matched to a song already in the library, and is not that song: nothing is deleted,
 * the Spotify song waits under Needs check (or is searched again) for the right one.
 */
const useNotThisSong = () => {
    const { t } = useTranslation();
    const wrongSong = useWrongSong();
    const run = (jobId: number, title: string) =>
        wrongSong.mutate(jobId, {
            onError: (error) => toast.error({ message: getMuboxErrorMessage(error) }),
            onSuccess: (result) =>
                toast.success({
                    message: t(
                        result.state === 'needs_check'
                            ? 'mubox.downloader.activity.notThisSong.choose'
                            : 'mubox.downloader.activity.notThisSong.searching',
                        { title },
                    ),
                }),
        });
    return { isPending: wrongSong.isPending, run };
};

/** What a found song's ⋮ menu can ask the page for, by the index of its search result. */
export interface FoundActions {
    /** reads the next songs of a playlist that goes on */
    onLoadMore: (item: number) => void;
    /** finds the whole playlist a video link also names, in that video's place */
    onWholePlaylist: (item: number) => void;
}

type Item = ActivityItem<Job, Find>;

const FoundActionsContext = createContext<FoundActions | null>(null);

/** What a card or a row can do: its ⋮ menu, and the one step its chip offers (Retry, Choose). */
const useItemActions = (item: Item) => {
    const { t } = useTranslation();
    const { isAdmin } = useMuboxAccess();
    const jobAction = useJobAction();
    const findAction = useFindAction();
    const { open } = useOpenInLibrary();
    const setChecked = useDownloaderStore((state) => state.setChecked);
    const notThisSong = useNotThisSong();
    const foundActions = useContext(FoundActionsContext);
    const { find, found, job } = item;
    const onError = (error: Error) => toast.error({ message: getMuboxErrorMessage(error) });

    const run = (verb: 'cancel' | 'clear' | 'retry') => {
        if (job) jobAction.mutate({ action: verb, id: job.id }, { onError });
        else if (find) findAction.mutate({ action: verb, id: find.id }, { onError });
    };
    const busy = jobAction.isPending || findAction.isPending;
    const state = job?.state ?? find?.state;

    const menu: ToolbarAction[] = [];
    if (found) {
        if (found.more && foundActions) {
            menu.push({
                icon: 'add',
                key: 'more',
                label: t('mubox.downloader.results.loadMoreSongs'),
                onClick: () => foundActions.onLoadMore(found.item),
            });
        }
        if (found.wholeUrl && foundActions) {
            menu.push({
                icon: 'playlist',
                key: 'whole',
                label: t('mubox.downloader.results.wholePlaylist'),
                onClick: () => foundActions.onWholePlaylist(found.item),
            });
        }
        menu.push({
            icon: 'x',
            key: 'remove',
            label: t('mubox.downloader.results.remove'),
            onClick: () => setChecked((current) => removeFound(current, found)),
        });
        if (found.entry !== null) {
            menu.push({
                danger: true,
                icon: 'delete',
                key: 'remove-link',
                label: t('mubox.downloader.results.removeLink'),
                onClick: () => setChecked((current) => removeFound(current, found, true)),
            });
        }
    }
    if (find?.state === 'needs_check') {
        menu.push({
            icon: 'warn',
            key: 'choose',
            label: t('mubox.downloader.activity.actions.chooseVideo'),
            onClick: () => openChooseSongDialog(find),
        });
    }
    if (state === 'queued' || state === 'needs_check') {
        menu.push({
            icon: 'x',
            key: 'cancel',
            label: t('mubox.downloader.activity.actions.cancel'),
            onClick: () => run('cancel'),
        });
    }
    if (item.status === 'failed') {
        menu.push(
            {
                icon: 'refresh',
                key: 'retry',
                label: t('mubox.downloader.activity.actions.retry'),
                onClick: () => run('retry'),
            },
            {
                icon: 'delete',
                key: 'clear',
                label: t('mubox.downloader.activity.actions.remove'),
                onClick: () => run('clear'),
            },
        );
    }
    if (isFinished(item.status) && job) {
        menu.push({
            icon: 'album',
            key: 'open',
            label: t('mubox.downloader.activity.actions.openAlbum'),
            onClick: () => void open(job, item.title),
        });
        if (isAdmin && job.state === 'done' && job.find_id) {
            menu.push({
                danger: true,
                icon: 'warn',
                key: 'wrong',
                label: t('mubox.downloader.activity.actions.wrongSong'),
                onClick: () => openWrongSongDialog(job.id, item.title),
            });
        }
        if (job.state === 'skipped' && job.find_id) {
            menu.push({
                icon: 'warn',
                key: 'not-this',
                label: t('mubox.downloader.activity.actions.notThisSong'),
                onClick: () => notThisSong.run(job.id, item.title),
            });
        }
    }
    if (item.videoId) {
        menu.push({
            href: trackUrl(item.videoId),
            icon: 'externalLink',
            key: 'youtube',
            label: t('mubox.downloader.activity.actions.openYoutube'),
            onClick: () => {},
        });
    }

    const chip =
        find?.state === 'needs_check'
            ? {
                  label: t('mubox.downloader.activity.actions.choose'),
                  onClick: () => openChooseSongDialog(find),
                  warn: true,
              }
            : item.status === 'failed'
              ? {
                    label: t('mubox.downloader.activity.actions.retry'),
                    onClick: () => run('retry'),
                    warn: false,
                }
              : null;

    return { busy, chip, menu };
};

/**
 * Where a song stands, in a few words under its artist on its card (a card has no mark): waiting, downloading,
 * why it failed, or already downloaded. None for a song downloaded or found by a search.
 */
/**
 * Where a card's song stands, as the mark on its cover: Needs your pick, Waiting, Searching YouTube, Downloading, Failed (why, in
 * a few plain words, on hover), Canceled, Downloaded or Already downloaded. A found song to pick has none.
 */
const useCardStatus = (item: Item): null | { hint?: string; kind: MarkKind; label: string } => {
    const { t } = useTranslation();
    const { find, job } = item;
    const state = (key: string) => t(`mubox.downloader.activity.cardState.${key}`);
    const owned = { kind: 'done' as const, label: state('alreadyDownloaded') };
    if (item.found) return item.found.owned ? owned : null;
    if (job && alreadyOwned(job)) return owned;
    if (item.status === 'done') return { kind: 'done', label: state('downloaded') };
    if (item.status === 'failed') {
        const raw = job ? job.state : find?.state;
        if (raw === 'canceled') return { kind: 'canceled', label: state('canceled') };
        const reason = failReason(job?.error ?? find?.note, raw);
        return {
            hint: t(`mubox.downloader.activity.failReason.${reason}`),
            kind: 'failed',
            label: state('failed'),
        };
    }
    if (item.status === 'check') return { kind: 'pick', label: state('needsPick') };
    if (item.status !== 'progress') return null;
    if (job?.state === 'running') return { kind: 'downloading', label: state('downloading') };
    return {
        kind: 'waiting',
        label: state(!job && find?.state === 'running' ? 'searching' : 'waiting'),
    };
};

/** The ⋮ menu of a card or a row: what can be done with that one song. */
const ItemMenu = ({ menu }: { menu: ToolbarAction[] }) => {
    const { t } = useTranslation();
    if (menu.length === 0) return null;
    return (
        <DropdownMenu position="bottom-end">
            <DropdownMenu.Target>
                <ActionIcon
                    aria-label={t('mubox.downloader.toolbar.more')}
                    icon="ellipsisVertical"
                    // the toolbar's icon size, as Retry or Choose and the status on a card
                    iconProps={{ size: 'lg' }}
                    title={t('mubox.downloader.toolbar.more')}
                    variant="default"
                />
            </DropdownMenu.Target>
            {/* marked, so the cards keep their places while it is open (useHeldOrder) */}
            <DropdownMenu.Dropdown data-song-menu>
                <MenuItems actions={menu} />
            </DropdownMenu.Dropdown>
        </DropdownMenu>
    );
};

/**
 * A found song's checkbox: picked songs download with Download. A song already in the library has nothing to
 * pick, only its mark.
 */
const FoundPick = ({ item }: { item: Item }) => {
    const { t } = useTranslation();
    const setChecked = useDownloaderStore((state) => state.setChecked);
    const { found } = item;
    if (!found) return null;
    if (found.owned) {
        const label = t('mubox.downloader.results.inLibrary');
        return (
            <span aria-label={label} className={styles.cardMark} role="img" title={label}>
                <Icon color="success" icon="success" />
            </span>
        );
    }
    return (
        <Checkbox
            aria-label={t('mubox.downloader.results.pick')}
            checked={found.picked}
            onChange={(event) => {
                const on = event.currentTarget.checked;
                setChecked((current) => pickFound(current, found, on));
            }}
            radius="sm"
            size="sm"
            title={t('mubox.downloader.results.pick')}
        />
    );
};

/**
 * A card's cover: the picture filling the square, or, with none (or one that fails), the Downloader's plain tile
 * with the bigger music icon. The picture goes straight into an <img>, as the rows' covers
 * do: a downloaded song's cover is already a local blob URL, and the shared Image would fetch() it again, which the
 * app's Content Security Policy refuses (connect-src has no blob:), so the card fell back to the tile.
 */
const CardImage = ({ src }: { src: null | string | undefined }) => {
    const [failed, setFailed] = useState<null | string>(null);
    // the picture fades in once it is decoded, each card on its own, rather than the page waiting for all of them
    const [shown, setShown] = useState<null | string>(null);
    if (!src || failed === src) {
        return (
            <span aria-hidden="true" className={styles.cardPlaceholder}>
                <Icon color="muted" icon="emptySongImage" size="25%" />
            </span>
        );
    }
    return (
        <img
            alt=""
            className={styles.cardImage}
            data-shown={shown === src || undefined}
            decoding="async"
            loading="lazy"
            onError={() => setFailed(src)}
            onLoad={() => setShown(src)}
            src={src}
        />
    );
};

/** A downloaded song's cover, from mubox. */
const LibraryCardCover = ({ videoId }: { videoId: string }) => {
    const { failed, src } = useMuboxCoverSrc(videoId, COVER_THUMB);
    return <CardImage src={failed ? null : src} />;
};

/** The cover of a song on its card: from mubox once downloaded, its YouTube thumbnail before. */
const CardCover = ({ item }: { item: Item }) =>
    isFinished(item.status) && item.job ? (
        <LibraryCardCover videoId={item.job.video_id} />
    ) : (
        <CardImage
            src={
                item.videoId
                    ? `https://i.ytimg.com/vi/${encodeURIComponent(item.videoId)}/mqdefault.jpg`
                    : null
            }
        />
    );

/** A downloaded song's title on its card: it opens the song in the library. */
const CardLibraryTitle = ({ job }: { job: Job }) => {
    const { t } = useTranslation();
    const { open, opening } = useOpenInLibrary();
    const title = jobTitle(job);
    return (
        <Text
            aria-busy={opening === job.id || undefined}
            className={`${cardStyles.row} ${cardStyles.bold} ${styles.cardTitleButton}`}
            component="button"
            onClick={() => void open(job, title)}
            size="md"
            title={t('mubox.downloader.activity.openInLibrary', { title })}
            type="button"
        >
            {title}
        </Text>
    );
};

/** A card's title, in the library card's own title style: to the song in the library, on YouTube, or plain. */
const CardTitle = ({ item }: { item: Item }) => {
    const { job } = item;
    if (job?.library_path && isFinished(item.status)) return <CardLibraryTitle job={job} />;
    return (
        <Text className={`${cardStyles.row} ${cardStyles.bold}`} size="md" title={item.title}>
            {job ? (
                <a href={trackUrl(job.video_id)} rel="noopener noreferrer" target="_blank">
                    {item.title}
                </a>
            ) : (
                item.title
            )}
        </Text>
    );
};

/**
 * One song as Mubox's own card, the one albums and songs have, drawn with that card's own styles: the cover,
 * the title and, muted, the artist and length. On the cover only: the checkbox (a found song) or where it stands
 * at its top left, the ⋮ menu at its top right, and Retry or Choose at its bottom right.
 */
// marks: where the song stands on its cover (Recently downloaded has none: every song there is downloaded)
const ActivityCard = memo(({ item, marks = true }: { item: Item; marks?: boolean }) => {
    const { busy, chip, menu } = useItemActions(item);
    const cardStatus = useCardStatus(item);
    const status = marks ? cardStatus : null;
    const setChecked = useDownloaderStore((state) => state.setChecked);
    const meta = [item.artist, formatDuration(item.duration)].filter(Boolean).join(' · ');
    const picked = Boolean(item.found?.picked);
    const { found } = item;
    const pickable = Boolean(found && !found.owned);

    // a click anywhere on the card picks the song, a second one unpicks it; the checkbox, the ⋮ menu (and what
    // it opens), Retry or Choose and the title's link keep their own clicks
    const onClick = (event: MouseEvent<HTMLDivElement>) => {
        if (!found || found.owned) return;
        const target = event.target as HTMLElement;
        if (!event.currentTarget.contains(target)) return;
        if (target.closest('a, button, input, label, [role="menu"], [role="menuitem"]')) return;
        setChecked((current) => pickFound(current, found, !found.picked));
    };

    return (
        <div
            className={`${cardStyles.container} ${cardStyles.poster} ${styles.card} ${picked ? cardStyles.selected : ''}`}
            data-pickable={pickable || undefined}
            data-picked={picked || undefined}
            onClick={pickable ? onClick : undefined}
        >
            <div className={cardStyles.imageContainer}>
                <CardCover item={item} />
                <div className={styles.cardCorners}>
                    {pickable ? (
                        // the checkbox shows on hover, and stays while the song is picked
                        <span className={styles.cardHover} data-keep={picked || undefined}>
                            <FoundPick item={item} />
                        </span>
                    ) : status ? (
                        // where the song stands, always shown (a song to pick has the checkbox here instead)
                        <StatusMark {...status} />
                    ) : (
                        // the empty corner keeps ⋮ on the right
                        <span />
                    )}
                    <span className={styles.cardHover}>
                        <ItemMenu menu={menu} />
                    </span>
                </div>
                {/* Retry (Retry all's icon) or Choose as an icon button, the toolbar's size: it covers little of
                    the cover */}
                {chip && (
                    <div className={styles.cardChip}>
                        <ActionIcon
                            aria-label={chip.label}
                            icon={chip.warn ? 'list' : 'refresh'}
                            iconProps={{ size: 'lg' }}
                            loading={!chip.warn && busy}
                            onClick={chip.onClick}
                            tooltip={{ label: chip.label }}
                            variant="default"
                        />
                    </div>
                )}
            </div>
            <div className={cardStyles.detailContainer}>
                <CardTitle item={item} />
                <Text className={`${cardStyles.row} ${cardStyles.muted}`} size="sm" title={meta}>
                    {meta || '\u00a0'}
                </Text>
            </div>
        </div>
    );
});

/** A song a search found, as a row: its checkbox, cover, title, who, length and where from, and its ⋮ menu. */
const FoundRow = memo(({ item }: { item: Item }) => {
    const { menu } = useItemActions(item);
    return (
        <div className={styles.row}>
            <span className={styles.rowLead}>
                <FoundPick item={item} />
            </span>
            {/* a Spotify song has no YouTube video yet, so no cover */}
            {item.videoId && <YoutubeCover videoId={item.videoId} />}
            <div className={styles.body}>
                <div className={styles.line} title={item.title}>
                    <TextScrolling fw={500} size="md" {...SCROLL}>
                        {item.title}
                    </TextScrolling>
                </div>
                <MetaLine parts={[item.artist, formatDuration(item.duration), item.source]} />
            </div>
            {menu.length > 0 && (
                <div className={styles.actions}>
                    <ItemMenu menu={menu} />
                </div>
            )}
        </div>
    );
});

/**
 * The time left for what is on its way, short, beside the ring; the long form in the same hover box as the
 * ring's, on hover or on keyboard focus.
 */
const TimeLeft = ({ count, paused }: { count: number; paused: boolean }) => {
    const { t } = useTranslation();
    const { etaShort, etaText } = useEta();
    const eta = count > 0 && !paused ? etaShort(count) : '';
    if (!eta) return null;
    const hint = t('mubox.downloader.activity.summary.timeLeftHint', { eta: etaText(count) });
    return (
        <Tooltip label={hint} withinPortal>
            <span aria-label={hint} className={styles.summaryEta} tabIndex={0}>
                {eta}
            </span>
        </Tooltip>
    );
};

/** Calls `onChange` when the element comes near the scrolling box's view (true) or leaves it (false). */
type Watch = (element: Element, onChange: (near: boolean) => void) => () => void;

const WatchContext = createContext<null | Watch>(null);

// how far outside the view a card is drawn already, so a scroll finds it ready
const NEAR = '600px 0px';

/** One IntersectionObserver for every card or row of a list, on its scrolling box. */
const useWatch = (root: HTMLDivElement | null): Watch => {
    const observer = useRef<IntersectionObserver | null>(null);
    const listeners = useRef(new Map<Element, (near: boolean) => void>());

    // a layout effect: it runs before the cards' own effects, which start watching. A new scrolling box (the
    // list shown, or grid and list swapped) gets a new observer, which takes over what was watched
    useLayoutEffect(() => {
        if (!root) return undefined;
        const watched = listeners.current;
        const next = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) watched.get(entry.target)?.(entry.isIntersecting);
            },
            { root, rootMargin: NEAR },
        );
        for (const element of watched.keys()) next.observe(element);
        observer.current = next;
        return () => {
            next.disconnect();
            if (observer.current === next) observer.current = null;
        };
    }, [root]);

    return useCallback<Watch>((element, onChange) => {
        listeners.current.set(element, onChange);
        observer.current?.observe(element);
        return () => {
            listeners.current.delete(element);
            observer.current?.unobserve(element);
        };
    }, []);
};

/**
 * One card or row of a list, drawn only while it is in or near the view: away from it, a plain box of the same
 * size keeps its place (and the scrollbar), so a long list costs no more than what is on screen.
 */
const NearCell = ({ children, kind }: { children: ReactNode; kind: 'card' | 'row' }) => {
    const watch = useContext(WatchContext);
    const ref = useRef<HTMLLIElement>(null);
    // `height`: the size it had when drawn, for the box that stands in for it
    const [state, setState] = useState({ height: 0, near: false });

    useEffect(() => {
        const element = ref.current;
        if (!watch || !element) return undefined;
        return watch(element, (near) =>
            setState((current) =>
                near
                    ? { ...current, near }
                    : { height: current.near ? element.offsetHeight : current.height, near },
            ),
        );
    }, [watch]);

    return (
        <li className={styles.cell} ref={ref}>
            {state.near ? (
                children
            ) : (
                <div
                    aria-hidden="true"
                    className={kind === 'card' ? styles.cardSpacer : styles.rowSpacer}
                    style={state.height ? { height: state.height } : undefined}
                />
            )}
        </li>
    );
};

/** The items as cards or as rows, as the toolbar says; rows are the detailed form (status line, details). */
const ItemList = ({
    empty,
    items,
    marks = true,
    onHover,
    onShowAll,
    view,
}: {
    empty?: string;
    items: Item[];
    /** the status on each card's cover (not in Recently downloaded, where every song is downloaded) */
    marks?: boolean;
    /** the pointer comes over the cards or rows (true) or leaves them (false) */
    onHover?: (over: boolean) => void;
    /** the filter hides everything: a button under the message shows all again */
    onShowAll?: () => void;
    view: 'grid' | 'list';
}) => {
    const { i18n, t } = useTranslation();
    const { isAdmin } = useMuboxAccess();
    const [box, setBox] = useState<HTMLDivElement | null>(null);
    const watch = useWatch(box);

    // the box takes the room under the toolbar even with nothing in it, so the row under the list stays at the
    // bottom; an empty list shows its message in the middle of it
    if (items.length === 0) {
        return (
            <div className={`${styles.items} ${styles.itemsEmpty}`}>
                {empty && <p className={styles.empty}>{empty}</p>}
                {empty && onShowAll && (
                    <Button
                        className={styles.button}
                        onClick={onShowAll}
                        size="compact-sm"
                        variant="subtle"
                    >
                        {t('mubox.downloader.toolbar.showAll')}
                    </Button>
                )}
            </div>
        );
    }
    // the box under the toolbar scrolls; the cards or rows in it keep their own height (a grid of cards that is
    // itself the scrolling box gets the box's height and squeezes its rows)
    if (view === 'grid') {
        return (
            <div
                className={styles.items}
                onPointerEnter={() => onHover?.(true)}
                onPointerLeave={() => onHover?.(false)}
                ref={setBox}
            >
                <WatchContext.Provider value={watch}>
                    <ul className={styles.cardGrid}>
                        {items.map((item) => (
                            <NearCell key={item.key} kind="card">
                                <ActivityCard item={item} marks={marks} />
                            </NearCell>
                        ))}
                    </ul>
                </WatchContext.Provider>
            </div>
        );
    }
    return (
        <div
            className={styles.items}
            onPointerEnter={() => onHover?.(true)}
            onPointerLeave={() => onHover?.(false)}
            ref={setBox}
        >
            <WatchContext.Provider value={watch}>
                <ul className={styles.listBare}>
                    {items.map((item) => (
                        <NearCell key={item.key} kind="row">
                            {item.found ? (
                                <FoundRow item={item} />
                            ) : isFinished(item.status) && item.job ? (
                                <RecentRow
                                    canDelete={isAdmin}
                                    job={item.job}
                                    locale={i18n.language}
                                />
                            ) : item.job ? (
                                <ActiveRow job={item.job} />
                            ) : item.find ? (
                                <FindRow find={item.find} />
                            ) : null}
                        </NearCell>
                    ))}
                </ul>
            </WatchContext.Provider>
        </div>
    );
};

/** The Download button of the toolbar, for the found songs that are picked. */
export interface DownloadAction {
    count: number;
    /** the time these take, shown on hover */
    hint: string;
    loading: boolean;
    onDownload: () => void;
}

/**
 * Activity: the songs a search found, what is on its way, what failed and what waits for the user's pick, as cards
 * or rows. Downloaded songs leave it for Recently downloaded. The toolbar has the batch ring, the order, the view,
 * the filter, in its ⋮ menu Pick all, Pick none, Clear found songs, Cancel all (asked first), Retry all and Clear
 * all failed, and Download when found songs are picked.
 */
/**
 * The items in their new order, or, while `held` or while a menu is open (a song's ⋮ menu), in the order they had,
 * with new ones after them: a card does not move away from under the pointer or from its open menu.
 */
const useHeldOrder = <T extends { key: string }>(items: T[], held: boolean): T[] => {
    const last = useRef<string[]>([]);
    return useMemo(() => {
        const hold = held || document.querySelector('[data-song-menu]') !== null;
        if (!hold) {
            last.current = items.map((item) => item.key);
            return items;
        }
        const byKey = new Map(items.map((item) => [item.key, item]));
        const known = new Set(last.current);
        const kept = last.current.flatMap((key) => {
            const item = byKey.get(key);
            return item ? [item] : [];
        });
        const next = [...kept, ...items.filter((item) => !known.has(item.key))];
        last.current = next.map((item) => item.key);
        return next;
    }, [held, items]);
};

/**
 * The items, with each one that did not change since the last time (the same fields, job and find) kept as its
 * earlier object: the lists are read again every few seconds, and only the cards and rows that changed are drawn
 * again.
 */
const useKeepSame = <T extends { key: string }>(items: T[]): T[] => {
    const previous = useRef(new Map<string, T>());
    return useMemo(() => {
        const next = keepSame(previous.current, items);
        previous.current = new Map(next.map((item) => [item.key, item]));
        return next;
    }, [items]);
};

// the one toast of Skip all, so a second one replaces the first one's Undo
const SKIPPED_TOAST = 'mubox-picks-skipped';

export const ActivityPanel = ({
    download,
    foundActions,
}: {
    download: DownloadAction;
    foundActions: FoundActions;
}) => {
    const { t } = useTranslation();
    const checked = useDownloaderStore((state) => state.checked);
    const setChecked = useDownloaderStore((state) => state.setChecked);
    const { data, isLoading } = useQuery(muboxQueries.jobs());
    // Spotify songs being found on YouTube show with the downloads, as the same cards (ADR-0014)
    const { data: findsData } = useQuery(muboxQueries.finds());
    const pause = useQueuePause();
    const view = useDownloaderViewStore((state) => state.activity);
    const setView = useDownloaderViewStore((state) => state.setView);

    const bulk = useJobsBulkAction();
    const findsBulk = useFindsAction();
    const skipChecks = useSkipChecks();
    const unskipChecks = useUnskipChecks();

    const since = useDownloaderStore((state) => state.since);
    const cleared = useDownloaderStore((state) => state.cleared);
    const clearFinished = useDownloaderStore((state) => state.clearFinished);

    const found = useMemo(() => foundItems<Job, Find, CheckedItem>(checked), [checked]);
    const activity = useMemo(() => {
        const jobs = data?.jobs ?? [];
        const finds = findsData?.finds ?? [];
        // the open songs, and the batch's finished ones until Clear finished (as the ring counts them)
        return activityItems(jobs, finds, { cleared, start: batchStart(jobs, finds, since) });
    }, [cleared, data, findsData, since]);
    const all = useKeepSame(useMemo(() => [...found, ...activity], [activity, found]));
    const sorted = useMemo(
        () => sortItems(filterItems(all, view.statuses), view.sort),
        [all, view.sort, view.statuses],
    );
    // the cards keep their places while the pointer is over them or one's menu is open: a song that changed group
    // moves at the next read of the lists (every few seconds) once the pointer has left
    const [hovered, setHovered] = useState(false);
    const shown = useHeldOrder(sorted, hovered);

    if (isLoading) return <Spinner container />;
    if (!data) return null;

    const onError = (error: Error) => toast.error({ message: getMuboxErrorMessage(error) });
    const waiting = activity.filter(
        (item) => item.job?.state === 'queued' || item.find?.state === 'queued',
    ).length;
    const failed = activity.filter((item) => item.status === 'failed');
    const picks = activity.filter((item) => item.find?.state === 'needs_check').length;
    const finished = activity.filter((item) => isFinished(item.status)).length;
    const onTheirWay = activity.filter((item) => item.status === 'progress').length;

    const actions: ToolbarAction[] = [];
    if (found.length > 0) {
        actions.push(
            {
                icon: 'success',
                key: 'pick-all',
                label: t('mubox.downloader.results.pickAll'),
                onClick: () => setChecked((current) => pickAllFound(current, true)),
            },
            {
                icon: 'x',
                key: 'pick-none',
                label: t('mubox.downloader.results.pickNone'),
                onClick: () => setChecked((current) => pickAllFound(current, false)),
            },
            {
                icon: 'delete',
                key: 'clear-found',
                label: t('mubox.downloader.toolbar.clearFound'),
                onClick: () => setChecked([]),
            },
        );
    }
    if (picks > 0) {
        actions.push({
            icon: 'mediaNext',
            key: 'skip-all',
            label: t('mubox.downloader.activity.actions.skipAll'),
            onClick: () =>
                skipChecks.mutate(undefined, {
                    onError,
                    onSuccess: ({ ids }) => {
                        if (ids.length === 0) return;
                        toast.hide(SKIPPED_TOAST);
                        toast.success({
                            action: {
                                label: t('mubox.downloader.activity.actions.undo'),
                                onClick: () => unskipChecks.mutate(ids, { onError }),
                            },
                            autoClose: 8000,
                            id: SKIPPED_TOAST,
                            message: t('mubox.downloader.activity.skipped', { count: ids.length }),
                        });
                    },
                }),
        });
    }
    if (waiting > 0) {
        actions.push({
            danger: true,
            icon: 'x',
            key: 'cancel-all',
            label: t('mubox.downloader.activity.actions.cancelAll'),
            onClick: () =>
                openConfirmDialog({
                    body: t('mubox.downloader.activity.cancelAllBody', { count: waiting }),
                    cancel: t('mubox.downloader.activity.actions.keep'),
                    confirm: t('mubox.downloader.activity.actions.cancelAll'),
                    onConfirm: () => {
                        bulk.mutate('cancel', { onError });
                        findsBulk.mutate('cancel-all', { onError });
                    },
                    title: t('mubox.downloader.activity.cancelAllTitle'),
                }),
        });
    }
    if (failed.length > 0) {
        actions.push(
            {
                icon: 'refresh',
                key: 'retry-all',
                label: t('mubox.downloader.activity.actions.retryAll'),
                onClick: () => {
                    if (failed.some((item) => item.job)) bulk.mutate('retry', { onError });
                    if (failed.some((item) => item.find)) findsBulk.mutate('retry', { onError });
                },
            },
            {
                icon: 'delete',
                key: 'clear-all',
                // forgets them, for when Cancel all was meant as "never mind"; nothing was downloaded for them
                label: t('mubox.downloader.activity.actions.clearAllFailed'),
                onClick: () => {
                    if (failed.some((item) => item.job)) bulk.mutate('clear', { onError });
                    if (failed.some((item) => item.find)) findsBulk.mutate('clear', { onError });
                },
            },
        );
    }

    if (finished > 0) {
        actions.push({
            icon: 'delete',
            key: 'clear-finished',
            // the batch is over: its finished songs leave Activity (they stay in Recently downloaded) and the
            // ring goes until the next Download
            label: t('mubox.downloader.activity.actions.clearFinished'),
            onClick: clearFinished,
        });
    }

    return (
        <aside className={styles.activity}>
            <ActivityToolbar
                lead={
                    <>
                        <BatchRing />
                        <TimeLeft count={onTheirWay} paused={Boolean(pause?.paused)} />
                    </>
                }
                list="activity"
            />
            <FoundActionsContext.Provider value={foundActions}>
                <ItemList
                    // nothing at all yet: the area stays empty until the first card
                    empty={
                        all.length === 0 ? undefined : t('mubox.downloader.toolbar.nothingShown')
                    }
                    items={shown}
                    onHover={setHovered}
                    onShowAll={
                        all.length > 0 ? () => setView('activity', { statuses: [] }) : undefined
                    }
                    view={view.view}
                />
            </FoundActionsContext.Provider>
            {/* always there, at the bottom, like Recently downloaded's: the actions that apply now, and Download
                at its right end */}
            <ListFoot
                actions={actions}
                trailing={
                    download.count > 0 && (
                        <Button
                            className={styles.button}
                            leftSection={<Icon icon="download" />}
                            loading={download.loading}
                            onClick={download.onDownload}
                            tooltip={download.hint ? { label: download.hint } : undefined}
                            variant="filled"
                        >
                            {t('mubox.downloader.results.downloadCount', { count: download.count })}
                        </Button>
                    )
                }
            />
        </aside>
    );
};

const CLEARED_TOAST = 'mubox-recent-cleared';

/**
 * Recently downloaded: the downloaded songs, as cards or rows, with the same toolbar as Activity (filtered by
 * album or playlist). Clear all only hides what is listed now (see recent-clear.store): the jobs, the files and
 * the library are left alone, and the toast offers Undo.
 */
export const RecentDownloads = () => {
    const { t } = useTranslation();
    // the same polled /jobs query as the activity panel
    const { data } = useQuery(muboxQueries.jobs());
    const mark = useRecentClearStore((state) => state.mark);
    const setMark = useRecentClearStore((state) => state.setMark);
    const view = useDownloaderViewStore((state) => state.recent);
    const setView = useDownloaderViewStore((state) => state.setView);

    const all = useKeepSame(useMemo(() => recentItems(data?.jobs ?? [], mark), [data, mark]));
    const sources = useMemo(() => itemSources(all), [all]);
    const shown = useMemo(
        () => sortItems(filterItems(all, [], view.sources), view.sort),
        [all, view.sort, view.sources],
    );

    const clearList = () => {
        if (!data) return;
        const previous = mark;
        setMark(Math.max(previous, recentClearMark(data.jobs)));

        // one toast at a time: a second clear replaces the first one's Undo
        toast.hide(CLEARED_TOAST);
        toast.success({
            action: {
                label: t('mubox.downloader.activity.actions.undo'),
                onClick: () => setMark(previous),
            },
            autoClose: 8000,
            id: CLEARED_TOAST,
            message: t('mubox.downloader.activity.cleared'),
        });
    };

    return (
        <section className={styles.activity}>
            <ActivityToolbar list="recent" sources={sources} />
            <ItemList
                empty={
                    all.length > 0
                        ? t('mubox.downloader.toolbar.nothingShown')
                        : mark > 0
                          ? t('mubox.downloader.activity.recentCleared')
                          : t('mubox.downloader.activity.recentEmpty')
                }
                items={shown}
                marks={false}
                onShowAll={all.length > 0 ? () => setView('recent', { sources: [] }) : undefined}
                view={view.view}
            />
            <ListFoot
                actions={
                    all.length > 0
                        ? [
                              {
                                  icon: 'delete',
                                  key: 'clear-all',
                                  label: t('mubox.downloader.activity.actions.clearAll'),
                                  onClick: clearList,
                              },
                          ]
                        : []
                }
            >
                <Button
                    className={styles.button}
                    component={Link}
                    size="compact-sm"
                    to={AppRoute.LIBRARY_SONGS}
                    variant="subtle"
                >
                    {t('mubox.downloader.activity.seeAll')}
                </Button>
            </ListFoot>
        </section>
    );
};
