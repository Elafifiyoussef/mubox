import i18n from 'i18next';
import {
    createContext,
    memo,
    ReactNode,
    SetStateAction,
    useCallback,
    useContext,
    useRef,
    useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { IconType } from 'react-icons';
import { RiAlbumLine, RiMusic2Line, RiPencilLine } from 'react-icons/ri';

import listStyles from '../library/library.module.css';
import styles from './health.module.css';

import cardStyles from '/@/renderer/components/item-card/item-card.module.css';
import {
    acceptAlbumReview,
    acceptReview,
    AcoustidAnswer,
    AlbumReviewItem,
    CleanupCover,
    CleanupOption,
    recheckReview,
    rejectReview,
    ReviewChoice,
    SongReviewItem,
} from '/@/renderer/features/mubox/api/cleanup-api';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { uploadTrackCover } from '/@/renderer/features/mubox/api/mubox-api';
import { MuboxCover } from '/@/renderer/features/mubox/components/mubox-cover';
import {
    ChangeRow,
    ChangeTable,
    ChangeText,
    CoverThumb,
} from '/@/renderer/features/mubox/health/change-table';
import { CoverButton } from '/@/renderer/features/mubox/health/cover-viewer';
import {
    fieldLabel,
    formatValue,
    namesLine,
    plainValue,
    songName,
    sourceLabel,
} from '/@/renderer/features/mubox/health/format';
import { formatLength, SongLine } from '/@/renderer/features/mubox/health/lists';
import { RELEASE_FIELDS, ReleaseChoice } from '/@/renderer/features/mubox/health/release-choice';
import {
    AlbumGroup,
    changeCount,
    hasSomethingToShow,
    isIdField,
    ReviewEntry,
} from '/@/renderer/features/mubox/health/review-kinds';
import { SongLink } from '/@/renderer/features/mubox/health/song-link';
import { nameCredit } from '/@/renderer/features/mubox/health/source-names';
import { useFileUrl, usePictureFile } from '/@/renderer/features/mubox/health/use-picture-file';
import { COVER_THUMB, useMuboxCoverSrc } from '/@/renderer/features/mubox/hooks/use-mubox-cover';
import { bumpCoverVersion } from '/@/renderer/features/mubox/lib/cover-version';
import { Accordion } from '/@/shared/components/accordion/accordion';
import { ActionIcon } from '/@/shared/components/action-icon/action-icon';
import { Badge } from '/@/shared/components/badge/badge';
import { Button } from '/@/shared/components/button/button';
import { Drawer } from '/@/shared/components/drawer/drawer';
import { DropdownMenu } from '/@/shared/components/dropdown-menu/dropdown-menu';
import { Icon } from '/@/shared/components/icon/icon';
import { TextInput } from '/@/shared/components/text-input/text-input';
import { Text } from '/@/shared/components/text/text';
import { toast } from '/@/shared/components/toast/toast';

/** The order fields are listed in: what people read first, the ids last. */
const ORDER = [
    'title',
    'artist',
    'artists',
    'album',
    'albumartist',
    'track',
    'disc',
    'date',
    'genre',
    'artist_sort',
    'albumartist_sort',
    'comp',
    'isrc',
    'acoustid_id',
    'mb_trackid',
    'mb_artistid',
    'mb_albumid',
    'mb_releasegroupid',
    'mb_albumartistid',
];

const byOrder = (a: string, b: string) => {
    const ia = ORDER.indexOf(a);
    const ib = ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
};

/**
 * What the cards' buttons go through. A card leaves the list at once and its request waits its
 * turn behind the others, so the page never waits on the backend; a card whose request fails
 * comes back with a message.
 */
export interface ReviewActions {
    /** The cards a Recheck is looking at: their buttons wait until it is done. */
    checking: ReadonlySet<number>;
    /** Runs one request after the ones before it; the lists are read again once none is left. */
    enqueue: <T>(task: () => Promise<T>) => Promise<T>;
    /** Takes the fields off the card (all of them: the card goes); null for a whole album card. */
    hide: (id: number, fields: null | string[]) => void;
    /** Each card's own choices (open, picks), kept while the card is out of view and not drawn. */
    kept: Map<string, unknown>;
    setChecking: (id: number, on: boolean) => void;
    settle: (id: number, fields: null | string[], task: () => Promise<unknown>) => void;
}

export const ReviewContext = createContext<null | ReviewActions>(null);

const useReview = () => {
    const actions = useContext(ReviewContext);
    if (!actions) throw new Error('Review cards need the review section around them');
    return actions;
};

/** Like useState, but the value outlives the card: scrolled out of view and back, it is the same. */
const useKeptState = <T,>(key: string, initial: T) => {
    const { kept } = useReview();
    const [value, setValue] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : initial));
    const set = useCallback(
        (next: SetStateAction<T>) =>
            setValue((previous) => {
                const value = typeof next === 'function' ? (next as (was: T) => T)(previous) : next;
                kept.set(key, value);
                return value;
            }),
        [key, kept],
    );
    return [value, set] as const;
};

type Pick =
    | { file: File; kind: 'file' }
    | { index: number; kind: 'option' }
    | { kind: 'keep' }
    | { kind: 'own'; value: string };

type SongField = SongReviewItem['data']['fields'][string];

const FIRST: Pick = { index: 0, kind: 'option' };

const pickKey = (pick: Pick) => (pick.kind === 'option' ? `option:${pick.index}` : pick.kind);

/**
 * What the box to type in starts with: the picked suggestion, or what the song has when it is kept. Names
 * are joined with "; ", since some names have a comma ("Tyler, The Creator").
 */
const ownStart = (entry: SongField, pick: Pick, field: string) => {
    if (pick.kind === 'own') return pick.value;
    const value = pick.kind === 'option' ? entry.options[pick.index]?.value : entry.current;
    return field === 'artists' && Array.isArray(value) ? value.join('; ') : plainValue(value);
};

const choiceOf = (picks: Record<string, Pick>, fields: string[]): ReviewChoice => {
    const choice: ReviewChoice = {};
    for (const field of fields) {
        const pick = picks[field] ?? FIRST;
        // a picture from the PC is sent on its own, before the card
        if (pick.kind === 'keep' || pick.kind === 'file') choice[field] = { skip: true };
        else if (pick.kind === 'own') choice[field] = { value: pick.value };
        else choice[field] = { option: pick.index };
    }
    return choice;
};

interface PickMenuProps {
    entry: SongField;
    field: string;
    /** A suggestion's name in the list. */
    labelOf: (option: CleanupOption) => string;
    onPick: (pick: Pick) => void;
    /** The ways to give your own value, last in the list. */
    own: { kind: 'file' | 'own'; label: string; onClick: () => void }[];
    pick: Pick;
}

/**
 * The end of a row: a small button that says what is picked (how sure the suggestion is, Keep, or My own)
 * and opens every suggestion with how sure it is, then Keep and your own. Where a suggestion comes from
 * shows on hover.
 */
const PickMenu = ({ entry, field, labelOf, onPick, own, pick }: PickMenuProps) => {
    const { t } = useTranslation();
    const score = (option: CleanupOption) => t('mubox.cleanup.card.score', { score: option.score });
    const option = pick.kind === 'option' ? entry.options[pick.index] : undefined;
    const label = option
        ? score(option)
        : t(pick.kind === 'keep' ? 'mubox.cleanup.keep' : 'mubox.cleanup.ownPicked');
    const picked = pickKey(pick);

    return (
        <DropdownMenu position="bottom-end" returnFocus={false}>
            <DropdownMenu.Target>
                <Button
                    aria-label={`${fieldLabel(field)}: ${label}`}
                    px="sm"
                    rightSection={<Icon icon="arrowDownS" />}
                    size="sm"
                    // the shared button leaves room after an icon, for one before the text
                    styles={{ section: { marginInlineEnd: 0 } }}
                    title={option && sourceLabel(option.source)}
                    variant="subtle"
                >
                    {label}
                </Button>
            </DropdownMenu.Target>
            <DropdownMenu.Dropdown>
                {entry.options.map((option, index) => (
                    <DropdownMenu.Item
                        isSelected={picked === `option:${index}`}
                        key={index}
                        onClick={() => onPick({ index, kind: 'option' })}
                        rightSection={
                            <span className={styles.optionMeta}>
                                {option.guess
                                    ? `${score(option)}, ${t('mubox.cleanup.card.guess')}`
                                    : score(option)}
                            </span>
                        }
                        title={sourceLabel(option.source)}
                    >
                        {labelOf(option)}
                    </DropdownMenu.Item>
                ))}
                <DropdownMenu.Item
                    isSelected={picked === 'keep'}
                    onClick={() => onPick({ kind: 'keep' })}
                >
                    {t('mubox.cleanup.keep')}
                </DropdownMenu.Item>
                {own.map(({ kind, label, onClick }) => (
                    <DropdownMenu.Item isSelected={picked === kind} key={kind} onClick={onClick}>
                        {label}
                    </DropdownMenu.Item>
                ))}
            </DropdownMenu.Dropdown>
        </DropdownMenu>
    );
};

interface FieldRowProps {
    entry: SongField;
    field: string;
    onPick: (pick: Pick) => void;
    pick: Pick;
}

/**
 * A song field: what the pick changes, marked in the text. Type my own turns the text into a box: Enter
 * or a click elsewhere is done with it, Escape goes back to the pick before.
 */
const FieldRow = ({ entry, field, onPick, pick }: FieldRowProps) => {
    const { t } = useTranslation();
    const [before, setBefore] = useState<null | Pick>(null);
    const typed = useRef<null | string>(null);
    const current = plainValue(entry.current, field);

    const change = () => {
        if (before && pick.kind === 'own') {
            return (
                <TextInput
                    aria-label={fieldLabel(field)}
                    autoFocus
                    className={styles.ownInput}
                    onBlur={() => setBefore(null)}
                    onChange={(event) => {
                        typed.current = event.currentTarget.value;
                        onPick({ kind: 'own', value: event.currentTarget.value });
                    }}
                    onFocus={(event) => event.currentTarget.select()}
                    onKeyDown={(event) => {
                        // an Enter or Escape that only ends Japanese typing is not for the box
                        if (event.nativeEvent.isComposing) return;
                        if (event.key === 'Enter') setBefore(null);
                        if (event.key === 'Escape') {
                            // the panel around it would close too
                            event.stopPropagation();
                            onPick(before);
                            setBefore(null);
                        }
                    }}
                    placeholder={t(
                        field === 'artists'
                            ? 'mubox.cleanup.ownPlaceholderArtists'
                            : 'mubox.cleanup.ownPlaceholder',
                    )}
                    size="sm"
                    value={pick.value}
                />
            );
        }
        if (pick.kind === 'keep') {
            return (
                <Text isMuted size="md">
                    {current || t('mubox.cleanup.staysEmpty')}
                </Text>
            );
        }
        if (pick.kind === 'own' && !pick.value.trim()) {
            return (
                <Text isMuted size="md">
                    {t('mubox.cleanup.noValue')}
                </Text>
            );
        }
        const after =
            pick.kind === 'option'
                ? plainValue(entry.options[pick.index]?.value, field)
                : ownStart(entry, pick, field);
        return <ChangeText after={after} before={current} />;
    };

    return (
        <ChangeRow
            end={
                <PickMenu
                    entry={entry}
                    field={field}
                    labelOf={(option) => formatValue(option.value, field)}
                    onPick={onPick}
                    own={[
                        {
                            kind: 'own',
                            label: t('mubox.cleanup.own'),
                            onClick: () => {
                                setBefore(pick);
                                onPick({
                                    kind: 'own',
                                    value: typed.current ?? ownStart(entry, pick, field),
                                });
                            },
                        },
                    ]}
                    pick={pick}
                />
            }
            field={field}
        >
            {change()}
        </ChangeRow>
    );
};

type CoverValue = null | { size?: null | number; url: string };

/**
 * The same picture at 250 px where the source offers one (Cover Art Archive, Deezer), for the small
 * preview box: a 1200 px picture per card is slow to load and to draw. Applying still uses `url`.
 */
const previewUrl = (url: string) =>
    url
        .replace(/^(https:\/\/[^/]*coverartarchive\.org\/.+)-(?:1200|500)\.jpg$/, '$1-250.jpg')
        .replace(/^(https:\/\/[^/]*dzcdn\.net\/images\/cover\/[0-9a-f]+\/)\d+x\d+-/, '$1250x250-');

/**
 * The picked cover, small, before its list. A picture that does not load says so, with Retry,
 * instead of the browser's broken image.
 */
const CoverPreview = ({ url }: { url: null | string }) => {
    const { t } = useTranslation();
    const [attempt, setAttempt] = useState(0);
    const [failed, setFailed] = useState(false);

    if (url && failed) {
        return (
            <span className={styles.coverPreview}>
                <span className={styles.previewBox}>
                    <Icon color="muted" icon="warn" />
                </span>
                <Text isMuted size="xs">
                    {t('mubox.cleanup.cover.failed')}
                </Text>
                <Button
                    onClick={() => {
                        setFailed(false);
                        setAttempt((n) => n + 1);
                    }}
                    size="compact-xs"
                    variant="subtle"
                >
                    {t('mubox.cleanup.cover.retry')}
                </Button>
            </span>
        );
    }
    return (
        <span className={styles.coverPreview}>
            <span className={styles.previewBox}>
                {url ? (
                    <CoverButton src={url}>
                        <img
                            alt=""
                            decoding="async"
                            key={attempt}
                            loading="lazy"
                            onError={() => setFailed(true)}
                            src={previewUrl(url)}
                        />
                    </CoverButton>
                ) : (
                    <Icon color="muted" icon="emptySongImage" />
                )}
            </span>
        </span>
    );
};

interface CoverRowProps {
    entry: SongField;
    onPick: (pick: Pick) => void;
    pick: Pick;
    videoId: string;
}

/**
 * The cover, as a row like the others: the cover now, then the picked one: a suggestion, a picture from
 * the PC, or a link to one.
 */
const CoverRow = ({ entry, onPick, pick, videoId }: CoverRowProps) => {
    const { t } = useTranslation();
    const labelOf = (option: CleanupOption) => {
        const size = (option.value as CoverValue)?.size;
        return size
            ? t('mubox.cleanup.cover.suggestedSize', { size })
            : t('mubox.cleanup.cover.suggested');
    };
    const option = pick.kind === 'option' ? entry.options[pick.index] : undefined;
    const fileUrl = useFileUrl(pick.kind === 'file' ? pick.file : null);
    const url = {
        file: fileUrl,
        keep: null,
        option: (option?.value as CoverValue)?.url ?? null,
        own: pick.kind === 'own' ? pick.value.trim() || null : null,
    }[pick.kind];

    const chooseFile = usePictureFile((file) => onPick({ file, kind: 'file' }));

    return (
        <ChangeRow
            end={
                <PickMenu
                    entry={entry}
                    field="cover"
                    labelOf={labelOf}
                    onPick={onPick}
                    own={[
                        {
                            kind: 'file',
                            label: t('mubox.cleanup.cover.file'),
                            onClick: chooseFile.open,
                        },
                        {
                            kind: 'own',
                            label: t('mubox.cleanup.cover.link'),
                            onClick: () =>
                                onPick({
                                    kind: 'own',
                                    value: pick.kind === 'own' ? pick.value : '',
                                }),
                        },
                    ]}
                    pick={pick}
                />
            }
            field="cover"
        >
            {(pick.kind === 'keep' || entry.current) && (
                <CoverThumb
                    change={pick.kind === 'keep' ? undefined : 'removed'}
                    cover={entry.current as CleanupCover | null}
                    videoId={videoId}
                />
            )}
            {pick.kind !== 'keep' && (
                <span className={styles.thumb}>
                    <CoverPreview key={url ?? ''} url={url} />
                    {option && <ins className={styles.added}>{labelOf(option)}</ins>}
                    {pick.kind === 'file' && (
                        <ins
                            className={`${styles.added} ${styles.fileName}`}
                            title={pick.file.name}
                        >
                            {pick.file.name}
                        </ins>
                    )}
                </span>
            )}
            {pick.kind === 'own' && (
                <TextInput
                    aria-label={t('mubox.cleanup.cover.link')}
                    autoFocus
                    className={styles.ownInput}
                    onChange={(event) => onPick({ kind: 'own', value: event.currentTarget.value })}
                    placeholder={t('mubox.cleanup.cover.linkPlaceholder')}
                    size="sm"
                    value={pick.value}
                />
            )}
        </ChangeRow>
    );
};

const ACOUSTID_STATES = [
    'bad_key',
    'bad_user_key',
    'error',
    'matched',
    'no_fpcalc',
    'no_key',
    'no_recording',
    'no_user_key',
    'off',
    'unknown',
    'unreadable',
    'weak',
];

/** What fingerprinting answered for this song, so "matched by name" never hides why. */
const AcoustidNote = ({ answer }: { answer?: AcoustidAnswer | null }) => {
    const { t } = useTranslation();
    const state = answer && ACOUSTID_STATES.includes(answer.state) ? answer.state : 'notRecorded';
    return (
        <Text isMuted size="sm">
            {t(`mubox.cleanup.acoustid.${state}`, {
                score: answer?.score ?? 0,
            })}
        </Text>
    );
};

/** Where a name on the card comes from, when that site's data asks for a credit. */
const NameCredit = ({ item }: { item: SongReviewItem }) => {
    const { t } = useTranslation();
    const sources = Object.values(item.data.fields).flatMap((field) =>
        field.options.map((option) => option.source),
    );
    const credit = nameCredit(sources, item.data.identity);
    if (!credit) return null;
    const site = sourceLabel(credit.site);
    return (
        <Text isMuted size="sm">
            {t('mubox.cleanup.card.nameFrom')}{' '}
            {credit.url ? (
                <a href={credit.url} rel="noreferrer noopener" target="_blank">
                    {site}
                </a>
            ) : (
                site
            )}{' '}
            {t('mubox.cleanup.card.nameLicence')}
        </Text>
    );
};

/** Look the card's songs up again; the new card (if any) takes this one's place. */
const useRecheck = (id: number) => {
    const { t } = useTranslation();
    const { checking: busy, enqueue, hide, setChecking } = useReview();
    const checking = busy.has(id);

    const recheck = async () => {
        setChecking(id, true);
        try {
            const result = await enqueue(() => recheckReview(id));
            hide(id, null);
            toast.success({
                message: result.reviewed
                    ? t('mubox.cleanup.recheck.done', { count: result.reviewed })
                    : t('mubox.cleanup.recheck.clean'),
            });
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setChecking(id, false);
        }
    };

    return { checking, recheck };
};

const RecheckButton = ({ checking, onClick }: { checking: boolean; onClick: () => void }) => {
    const { t } = useTranslation();
    return (
        <Button
            leftSection={<Icon icon="refresh" />}
            loading={checking}
            onClick={onClick}
            variant="subtle"
        >
            {t('mubox.cleanup.recheck.label')}
        </Button>
    );
};

const NOTES = [
    'single',
    'has genre',
    'artist genre',
    'title reading',
    'unsure track',
    'other album',
    'other edition',
    'other script',
    'weak match',
] as const;

/** A typed track, disc or year the backend would refuse, checked before a picture is sent on its own. */
const typedProblem = (picks: Record<string, Pick>, shown: string[]) => {
    for (const field of ['track', 'disc', 'date'] as const) {
        const pick = picks[field];
        if (!shown.includes(field) || pick?.kind !== 'own' || !pick.value.trim()) continue;
        const value = pick.value.trim();
        const fits =
            field === 'date'
                ? /^\d{4}(-\d{2}-\d{2})?$/.test(value)
                : /^\d+$/.test(value) && +value >= 1;
        if (!fits) return i18n.t(`mubox.cleanup.typedCheck.${field}`);
    }
    return null;
};

const picksOf = (kept: Map<string, unknown>, item: SongReviewItem) =>
    (kept.get(`song-${item.id}-picks`) ?? {}) as Record<string, Pick>;

/** Apply or turn down what a song's card shows, with the picks made in its panel. */
const settleSong = (actions: ReviewActions, item: SongReviewItem, how: 'apply' | 'reject') => {
    const shown = Object.keys(item.data.fields);
    actions.settle(item.id, shown, async () => {
        if (how === 'reject') return rejectReview(item.id);
        const picks = picksOf(actions.kept, item);
        const cover = shown.includes('cover') ? picks.cover : undefined;
        // first the picture: when it fails, the card comes back with every choice still on it
        if (cover?.kind === 'file') {
            const problem = typedProblem(picks, shown);
            if (problem) throw new Error(problem);
            await uploadTrackCover(item.video_id, cover.file);
            bumpCoverVersion(item.video_id);
        }
        return acceptReview(item.id, choiceOf(picks, shown));
    });
};

/** The track number the card would write, else the one the file has now. */
const trackOf = (item: SongReviewItem) => {
    const value = item.data.fields.track?.options[0]?.value;
    if (typeof value === 'number') return value;
    return typeof item.song.track === 'number' ? item.song.track : null;
};

const firstText = (entry: SongField | undefined) => {
    const value = entry?.options[0]?.value;
    return typeof value === 'string' || typeof value === 'number' ? String(value) : null;
};

/** Album artist, year and how many songs, for an album's card and panel. */
const albumLine = (artist: null | string, year: null | string, count?: number) =>
    namesLine([
        artist,
        year?.slice(0, 4),
        count ? i18n.t('mubox.cleanup.card.songs', { count }) : null,
    ]);

const groupInfo = (group: AlbumGroup) => {
    const fieldOf = (name: string) =>
        group.items.map((item) => item.data.fields[name]).find(Boolean);
    const artist =
        firstText(fieldOf('albumartist')) ??
        ([...new Set(group.items.map((item) => item.song.artist).filter(Boolean))].join(', ') ||
            null);
    return {
        artist,
        cover: (fieldOf('cover')?.options[0]?.value as CoverValue)?.url ?? null,
        items: [...group.items].sort((a, b) => (trackOf(a) ?? Infinity) - (trackOf(b) ?? Infinity)),
        year: firstText(fieldOf('date')),
    };
};

const albumInfo = (item: AlbumReviewItem) => {
    const values = item.data.values?.[item.data.songs[0]] ?? {};
    return {
        artist: typeof values.albumartist === 'string' ? values.albumartist : null,
        year: typeof values.date === 'string' ? values.date : null,
    };
};

/** A plain <img>: the shared Image would fetch() a blob: cover, which the CSP's connect-src refuses. */
const CardImage = ({ src }: { src: null | string | undefined }) => {
    const [failed, setFailed] = useState<null | string>(null);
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
            decoding="async"
            loading="lazy"
            onError={() => setFailed(src)}
            src={src}
        />
    );
};

const SongCardImage = ({ videoId }: { videoId: string }) => {
    const { failed, src } = useMuboxCoverSrc(videoId, COVER_THUMB);
    return <CardImage src={failed ? null : src} />;
};

interface GridCardProps {
    /** Shown on hover at the cover's bottom right. */
    actions?: ReactNode;
    /** What `count` counts, in words: the badge's tooltip. */
    badge: string;
    /** The badge's icon: a pencil for changes, a note for songs. */
    badgeIcon: IconType;
    count: number;
    cover: ReactNode;
    onOpen: () => void;
    sub: string;
    title: string;
    /** What the card is about, as the sidebar's icon at the cover's bottom left. */
    type: 'album' | 'track';
}

/** The sidebar's Albums or Tracks icon, always shown on a card's cover. */
const TypeChip = ({ type }: { type: 'album' | 'track' }) => {
    const { t } = useTranslation();
    const label = t(`entity.${type}`, { count: 1 });
    const TypeIcon = type === 'album' ? RiAlbumLine : RiMusic2Line;
    return (
        <span
            aria-label={label}
            className={`${styles.cardTile} ${styles.cardType}`}
            role="img"
            title={label}
        >
            <TypeIcon />
        </span>
    );
};

/** The library grid's card: the cover, a badge on it, the title and a line under it. A click opens the panel. */
const GridCard = ({
    actions,
    badge,
    badgeIcon: BadgeIcon,
    count,
    cover,
    onOpen,
    sub,
    title,
    type,
}: GridCardProps) => (
    <div
        className={`${cardStyles.container} ${cardStyles.poster} ${styles.gridCard}`}
        onClick={(event) => {
            if (!(event.target as HTMLElement).closest('a, button, input')) onOpen();
        }}
        onKeyDown={(event) => {
            if (
                (event.key === 'Enter' || event.key === ' ') &&
                event.target === event.currentTarget
            ) {
                event.preventDefault();
                onOpen();
            }
        }}
        role="button"
        tabIndex={0}
    >
        <div className={cardStyles.imageContainer}>
            {cover}
            <span
                aria-label={badge}
                className={`${styles.cardTile} ${styles.cardCount}`}
                role="img"
                title={badge}
            >
                <BadgeIcon />
                {count}
            </span>
            <TypeChip type={type} />
            {actions && <div className={`${styles.cardChip} ${styles.cardHover}`}>{actions}</div>}
        </div>
        <div className={cardStyles.detailContainer}>
            <Text className={`${cardStyles.row} ${cardStyles.bold}`} size="md" title={title}>
                {title}
            </Text>
            <Text className={`${cardStyles.row} ${cardStyles.muted}`} size="sm" title={sub}>
                {sub || '\u00a0'}
            </Text>
        </div>
    </div>
);

const CardAction = ({
    disabled,
    icon,
    label,
    onClick,
}: {
    disabled?: boolean;
    icon: 'check' | 'x';
    label: string;
    onClick: () => void;
}) => (
    <ActionIcon
        aria-label={label}
        disabled={disabled}
        icon={icon}
        iconProps={{ size: 'lg' }}
        onClick={onClick}
        tooltip={{ label }}
        variant="default"
    />
);

interface OpenProps {
    onOpen: () => void;
}

export const SongGridCard = memo(({ item, onOpen }: OpenProps & { item: SongReviewItem }) => {
    const { t } = useTranslation();
    const actions = useReview();
    const count = changeCount(item);
    if (!hasSomethingToShow(item)) return null;
    return (
        <GridCard
            actions={
                <>
                    <CardAction
                        disabled={actions.checking.has(item.id)}
                        icon="x"
                        label={t('mubox.cleanup.reject')}
                        onClick={() => settleSong(actions, item, 'reject')}
                    />
                    <CardAction
                        disabled={actions.checking.has(item.id)}
                        icon="check"
                        label={t('mubox.cleanup.apply')}
                        onClick={() => settleSong(actions, item, 'apply')}
                    />
                </>
            }
            badge={t('mubox.cleanup.card.changes', { count })}
            badgeIcon={RiPencilLine}
            count={count}
            cover={<SongCardImage videoId={item.video_id} />}
            onOpen={onOpen}
            sub={item.song.artist ?? ''}
            title={songName(item.song, item.video_id)}
            type="track"
        />
    );
});

export const GroupGridCard = memo(({ group, onOpen }: OpenProps & { group: AlbumGroup }) => {
    const { t } = useTranslation();
    const actions = useReview();
    const { artist, cover, year } = groupInfo(group);
    const count = group.items.length;
    return (
        <GridCard
            actions={
                <CardAction
                    icon="check"
                    label={t('mubox.cleanup.group.apply', { count })}
                    onClick={() =>
                        group.items.forEach((item) => settleSong(actions, item, 'apply'))
                    }
                />
            }
            badge={t('mubox.cleanup.card.songs', { count })}
            badgeIcon={RiMusic2Line}
            count={count}
            cover={
                cover ? (
                    <CardImage src={previewUrl(cover)} />
                ) : (
                    <SongCardImage videoId={group.items[0].video_id} />
                )
            }
            onOpen={onOpen}
            sub={albumLine(artist, year)}
            title={group.album}
            type="album"
        />
    );
});

export const AlbumGridCard = memo(({ item, onOpen }: OpenProps & { item: AlbumReviewItem }) => {
    const { t } = useTranslation();
    const { checking, settle } = useReview();
    const act = (action: 'apply' | 'keep') =>
        settle(item.id, null, () => acceptAlbumReview(item.id, action));
    return (
        <GridCard
            actions={
                <>
                    <CardAction
                        disabled={checking.has(item.id)}
                        icon="x"
                        label={t('mubox.cleanup.album.keep')}
                        onClick={() => act('keep')}
                    />
                    <CardAction
                        disabled={checking.has(item.id)}
                        icon="check"
                        label={t('mubox.cleanup.album.apply')}
                        onClick={() => act('apply')}
                    />
                </>
            }
            badge={t('mubox.cleanup.card.songs', { count: item.data.songs.length })}
            badgeIcon={RiMusic2Line}
            count={item.data.songs.length}
            cover={<SongCardImage videoId={item.video_id} />}
            onOpen={onOpen}
            sub={t('mubox.cleanup.album.was', {
                current: item.data.current ?? t('mubox.cleanup.noValue'),
            })}
            title={item.data.proposed}
            type="album"
        />
    );
});

// --- the panel -----------------------------------------------------------------------------------------------------

const PanelHead = ({
    badge,
    cover,
    sub,
    title,
}: {
    badge?: ReactNode;
    cover: ReactNode;
    sub: string;
    title: ReactNode;
}) => (
    <div className={styles.panelHead}>
        <span className={styles.panelCover}>{cover}</span>
        <div className={styles.headText}>
            {title}
            <Text isMuted size="sm">
                {sub}
            </Text>
        </div>
        {badge && <div className={styles.headEnd}>{badge}</div>}
    </div>
);

interface SongPanelProps {
    item: SongReviewItem;
    /** Inside an album's panel, under the song's own line: no head of its own. */
    nested?: boolean;
}

/**
 * Everything about one song's changes: why it waits, each field before and after with its choices, the
 * ids folded away, the releases that have the song, and its buttons.
 */
const SongPanel = ({ item, nested }: SongPanelProps) => {
    const { t } = useTranslation();
    const actions = useReview();
    const { settle } = actions;
    const { checking, recheck } = useRecheck(item.id);
    const [picks, setPicks] = useKeptState<Record<string, Pick>>(`song-${item.id}-picks`, {});
    const all = item.data.fields;
    const every = Object.keys(all);
    const ids = every.filter(isIdField).sort(byOrder);
    const fields = every.filter((f) => f !== 'cover' && !isIdField(f)).sort(byOrder);
    const setPick = (field: string) => (pick: Pick) => setPicks((p) => ({ ...p, [field]: pick }));
    const via = item.data.match?.via;
    const notes = NOTES.filter((why) => Object.values(all).some((f) => f.why === why));
    const rows = (list: string[]) =>
        list.map((field) => (
            <FieldRow
                entry={all[field]}
                field={field}
                key={field}
                onPick={setPick(field)}
                pick={picks[field] ?? FIRST}
            />
        ));

    return (
        <div className={styles.panel}>
            {!nested && (
                <PanelHead
                    badge={
                        via && (
                            <Badge variant="outline">
                                {t(`mubox.cleanup.why.${via}`)}{' '}
                                {t('mubox.cleanup.card.score', { score: item.data.match?.score })}
                            </Badge>
                        )
                    }
                    cover={<SongCardImage videoId={item.video_id} />}
                    sub={[item.song.artist, item.song.album].filter(Boolean).join(' - ')}
                    title={
                        <SongLink
                            names={(all.title?.options ?? []).map((o) =>
                                typeof o.value === 'string' ? o.value : null,
                            )}
                            title={songName(item.song, item.video_id)}
                            videoId={item.video_id}
                        >
                            <Text component="span" fw={500}>
                                {songName(item.song, item.video_id)}
                            </Text>
                        </SongLink>
                    }
                />
            )}

            <section className={styles.group}>
                <AcoustidNote answer={item.data.acoustid} />
                <NameCredit item={item} />
                {notes.map((why) => (
                    <Text isMuted key={why} size="sm">
                        {why === 'title reading' && item.data.musicbrainz === 'off'
                            ? t('mubox.cleanup.whyNote.musicbrainz_off')
                            : t(`mubox.cleanup.whyNote.${why.replace(' ', '_')}`)}
                    </Text>
                ))}
            </section>

            {(every.includes('cover') || fields.length > 0) && (
                <ChangeTable>
                    {every.includes('cover') && (
                        <CoverRow
                            entry={all.cover}
                            onPick={setPick('cover')}
                            pick={picks.cover ?? FIRST}
                            videoId={item.video_id}
                        />
                    )}
                    {rows(fields)}
                </ChangeTable>
            )}

            <Accordion className={styles.fold} multiple>
                <ReleaseChoice
                    artist={item.song.artist}
                    id={item.id}
                    onChoose={(task) =>
                        settle(
                            item.id,
                            RELEASE_FIELDS.filter((f) => every.includes(f)),
                            task,
                        )
                    }
                    releases={item.data.releases ?? []}
                    suggested={item.data.match?.release}
                />
                {ids.length > 0 && (
                    <Accordion.Item value="ids">
                        <Accordion.Control>{t('mubox.cleanup.card.ids')}</Accordion.Control>
                        <Accordion.Panel>
                            <Text isMuted size="sm">
                                {t('mubox.cleanup.card.idsHelp')}
                            </Text>
                            <ChangeTable>
                                {ids.map((field) => (
                                    <ChangeRow field={field} key={field}>
                                        <ChangeText
                                            after={plainValue(all[field].options[0]?.value, field)}
                                            before={plainValue(all[field].current, field)}
                                        />
                                    </ChangeRow>
                                ))}
                            </ChangeTable>
                        </Accordion.Panel>
                    </Accordion.Item>
                )}
            </Accordion>

            <div className={styles.actions}>
                <RecheckButton checking={checking} onClick={recheck} />
                <Button
                    disabled={checking}
                    leftSection={<Icon icon="lock" />}
                    onClick={() => settle(item.id, every, () => rejectReview(item.id, true))}
                    variant="subtle"
                >
                    {t('mubox.cleanup.neverTouch')}
                </Button>
                <Button
                    disabled={checking}
                    onClick={() => settleSong(actions, item, 'reject')}
                    variant="default"
                >
                    {t('mubox.cleanup.reject')}
                </Button>
                <Button
                    disabled={checking}
                    onClick={() => settleSong(actions, item, 'apply')}
                    variant="filled"
                >
                    {t('mubox.cleanup.apply')}
                </Button>
            </div>
        </div>
    );
};

/** An album's songs in track order, each opening to its own changes, and one button for all of them. */
const GroupPanel = ({ group }: { group: AlbumGroup }) => {
    const { t } = useTranslation();
    const actions = useReview();
    const { artist, cover, items, year } = groupInfo(group);
    const count = group.items.length;
    return (
        <div className={styles.panel}>
            <PanelHead
                cover={
                    cover ? (
                        <CardImage src={previewUrl(cover)} />
                    ) : (
                        <SongCardImage videoId={group.items[0].video_id} />
                    )
                }
                sub={albumLine(artist, year, count)}
                title={<Text fw={500}>{group.album}</Text>}
            />
            <Text isMuted size="sm">
                {t('mubox.cleanup.group.cards')}
            </Text>
            <div className={styles.actions}>
                <Button
                    onClick={() =>
                        group.items.forEach((item) => settleSong(actions, item, 'apply'))
                    }
                    variant="filled"
                >
                    {t('mubox.cleanup.group.apply', { count })}
                </Button>
            </div>
            <Accordion className={styles.fold} multiple>
                {items.map((item) => (
                    <Accordion.Item key={item.id} value={String(item.id)}>
                        <Accordion.Control>
                            <div className={styles.trackLine}>
                                <span className={styles.trackNumber}>{trackOf(item) ?? '-'}</span>
                                <span className={styles.coverTile}>
                                    <MuboxCover videoId={item.video_id} />
                                </span>
                                <div className={styles.headText}>
                                    <Text fw={500} truncate>
                                        {songName(item.song, item.video_id)}
                                    </Text>
                                    <Text isMuted size="sm" truncate>
                                        {t('mubox.cleanup.card.changes', {
                                            count: changeCount(item),
                                        })}
                                    </Text>
                                </div>
                            </div>
                        </Accordion.Control>
                        <Accordion.Panel>
                            <SongPanel item={item} nested />
                        </Accordion.Panel>
                    </Accordion.Item>
                ))}
            </Accordion>
        </div>
    );
};

/** An album rename: why, its songs as a track list with what each becomes, and its buttons. */
const AlbumPanel = ({ item }: { item: AlbumReviewItem }) => {
    const { t } = useTranslation();
    const { settle } = useReview();
    const { checking, recheck } = useRecheck(item.id);
    const { blocked, by, current, proposed, songs, split, tracks, values } = item.data;
    const { artist, year } = albumInfo(item);
    const act = (action: 'apply' | 'keep' | 'unlock') =>
        settle(item.id, null, async () => {
            const result = (await acceptAlbumReview(item.id, action)) as { looking_again?: number };
            // the album's songs are looked at again in the background: their cards come back when it is done
            if (action === 'unlock' && result?.looking_again) {
                toast.info({
                    message: t('mubox.cleanup.album.lookingAgain', { count: result.looking_again }),
                });
            }
            return result;
        });
    const songValues = (id: string) =>
        Object.entries(values?.[id] ?? {})
            .filter(([field]) => field !== 'album')
            .map(([field, value]) => `${fieldLabel(field)}: ${formatValue(value, field)}`);

    return (
        <div className={styles.panel}>
            <PanelHead
                badge={
                    <Badge variant="outline">
                        {t('mubox.cleanup.card.score', { score: item.data.score })}
                    </Badge>
                }
                cover={<SongCardImage videoId={item.video_id} />}
                sub={albumLine(artist, year, songs.length)}
                title={
                    <Text fw={500}>
                        {t('mubox.cleanup.album.title', { current: current ?? '', proposed })}
                    </Text>
                }
            />
            <section className={styles.group}>
                {blocked.length > 0 && (
                    <Text isMuted size="sm">
                        {t('mubox.cleanup.album.blocked', {
                            count: blocked.length,
                            current: current ?? '',
                        })}
                    </Text>
                )}
                {split.length > 0 && (
                    <Text isMuted size="sm">
                        {t('mubox.cleanup.album.split', { count: split.length })}
                    </Text>
                )}
                {by === 'length' && (
                    <Text isMuted size="sm">
                        {t('mubox.cleanup.album.byLength')}
                    </Text>
                )}
                <Text isMuted size="sm">
                    {t('mubox.cleanup.album.applyHelp')}
                </Text>
            </section>
            <ul className={listStyles.list}>
                {songs.map((id) => {
                    const track = tracks?.[id];
                    const becomes = track
                        ? t('mubox.cleanup.album.becomes', {
                              length: formatLength(track.length),
                              title: track.title ?? '',
                              track: track.track ?? '-',
                          })
                        : null;
                    return (
                        <SongLine
                            after={
                                <>
                                    {blocked.includes(id) && <Icon color="muted" icon="lock" />}
                                    {split.includes(id) && (
                                        <Badge variant="outline">
                                            {t('mubox.cleanup.album.otherRelease')}
                                        </Badge>
                                    )}
                                </>
                            }
                            key={id}
                            sub={namesLine([becomes, ...songValues(id)])}
                            title={songName(item.data.names?.[id], track?.song ?? id)}
                            videoId={id}
                        />
                    );
                })}
            </ul>
            <div className={styles.actions}>
                <RecheckButton checking={checking} onClick={recheck} />
                {blocked.length > 0 && (
                    <Button
                        disabled={checking}
                        leftSection={<Icon icon="lockOpen" />}
                        onClick={() => act('unlock')}
                        variant="default"
                    >
                        {t('mubox.cleanup.album.unlock')}
                    </Button>
                )}
                <Button disabled={checking} onClick={() => act('keep')} variant="default">
                    {t('mubox.cleanup.album.keep')}
                </Button>
                <Button disabled={checking} onClick={() => act('apply')} variant="filled">
                    {t('mubox.cleanup.album.apply')}
                </Button>
            </div>
        </div>
    );
};

/** The panel at the right for the card that was clicked; it closes once that card is settled. */
export const ReviewPanel = ({
    entry,
    onClose,
}: {
    entry: null | ReviewEntry;
    onClose: () => void;
}) => (
    <Drawer
        classNames={{ content: styles.drawer, header: styles.drawerHeader }}
        onClose={onClose}
        opened={!!entry}
        padding="2xl"
        position="right"
        size="xl"
    >
        {entry?.type === 'group' && <GroupPanel group={entry.group} />}
        {entry?.type === 'item' && entry.item.kind === 'song' && <SongPanel item={entry.item} />}
        {entry?.type === 'item' && entry.item.kind === 'album' && <AlbumPanel item={entry.item} />}
    </Drawer>
);
