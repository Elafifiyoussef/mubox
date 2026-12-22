import i18n from 'i18next';
import {
    createContext,
    memo,
    ReactNode,
    SetStateAction,
    useCallback,
    useContext,
    useState,
} from 'react';
import { useTranslation } from 'react-i18next';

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
import { MuboxCover } from '/@/renderer/features/mubox/components/mubox-cover';
import { ChangeRow, ChangeTable, CoverThumb } from '/@/renderer/features/mubox/health/change-table';
import { fieldLabel, formatValue, sourceLabel } from '/@/renderer/features/mubox/health/format';
import { formatLength, SongLine } from '/@/renderer/features/mubox/health/lists';
import { RELEASE_FIELDS, ReleaseChoice } from '/@/renderer/features/mubox/health/release-choice';
import {
    AlbumGroup,
    ChangeKind,
    fieldKind,
    ReviewEntry,
    visibleFields,
} from '/@/renderer/features/mubox/health/review-kinds';
import { SongLink } from '/@/renderer/features/mubox/health/song-link';
import { useMuboxCoverSrc } from '/@/renderer/features/mubox/hooks/use-mubox-cover';
import { Accordion } from '/@/shared/components/accordion/accordion';
import { ActionIcon } from '/@/shared/components/action-icon/action-icon';
import { Badge } from '/@/shared/components/badge/badge';
import { Button } from '/@/shared/components/button/button';
import { Drawer } from '/@/shared/components/drawer/drawer';
import { Icon } from '/@/shared/components/icon/icon';
import { Select } from '/@/shared/components/select/select';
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
    /** Runs one request after the ones before it; the lists are read again once none is left. */
    enqueue: <T>(task: () => Promise<T>) => Promise<T>;
    /** Takes the fields off the card (all of them: the card goes); null for a whole album card. */
    hide: (id: number, fields: null | string[]) => void;
    /** Each card's own choices (open, picks), kept while the card is out of view and not drawn. */
    kept: Map<string, unknown>;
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

type Pick = { index: number; kind: 'option' } | { kind: 'keep' } | { kind: 'own'; value: string };

type SongField = SongReviewItem['data']['fields'][string];

const FIRST: Pick = { index: 0, kind: 'option' };

const pickKey = (pick: Pick) => (pick.kind === 'option' ? `option:${pick.index}` : pick.kind);

const pickOf = (value: string, entry: SongField, field: string): Pick => {
    if (value === 'keep') return { kind: 'keep' };
    if (value === 'own') {
        const now = field === 'cover' || entry.current === null ? '' : formatValue(entry.current);
        return { kind: 'own', value: now };
    }
    return { index: Number(value.split(':')[1]), kind: 'option' };
};

const choiceOf = (picks: Record<string, Pick>, fields: string[]): ReviewChoice => {
    const choice: ReviewChoice = {};
    for (const field of fields) {
        const pick = picks[field] ?? FIRST;
        if (pick.kind === 'keep') choice[field] = { skip: true };
        else if (pick.kind === 'own') choice[field] = { value: pick.value };
        else choice[field] = { option: pick.index };
    }
    return choice;
};

/** How sure a suggestion is, as "88%" ("60%, a guess"). Where it comes from shows on hover. */
const OptionMeta = ({ option }: { option: CleanupOption }) => {
    const { t } = useTranslation();
    const score = t('mubox.cleanup.card.score', { score: option.score });
    return (
        <span className={styles.optionMeta} title={sourceLabel(option.source)}>
            {option.guess ? `${score}, ${t('mubox.cleanup.card.guess')}` : score}
        </span>
    );
};

interface PickListProps {
    data: { label: string; value: string }[];
    entry: SongField;
    field: string;
    onPick: (pick: Pick) => void;
    pick: Pick;
}

/** The list of choices of a row: every suggestion with how sure it is, then Keep and your own. */
const PickList = ({ data, entry, field, onPick, pick }: PickListProps) => {
    const byKey = new Map<string, CleanupOption>(
        entry.options.map((option, index) => [`option:${index}`, option]),
    );
    return (
        <Select
            aria-label={fieldLabel(field)}
            data={data}
            onChange={(value) => value && onPick(pickOf(value, entry, field))}
            renderOption={({ option }) => {
                const source = byKey.get(option.value);
                return (
                    <div className={styles.optionLine}>
                        <span>{option.label}</span>
                        {source && <OptionMeta option={source} />}
                    </div>
                );
            }}
            value={pickKey(pick)}
        />
    );
};

interface FieldRowProps {
    /** What the song has now, when it is not the entry's (an album group's "differs per song"). */
    current?: string;
    entry: SongField;
    field: string;
    onPick: (pick: Pick) => void;
    pick: Pick;
}

/**
 * A song field. Its suggestion is a list that holds every suggestion with where it comes from and
 * how sure it is, then Keep and Type my own. Type my own adds a box beside the list.
 */
const FieldRow = ({ current, entry, field, onPick, pick }: FieldRowProps) => {
    const { t } = useTranslation();
    const data = [
        ...entry.options.map((option, index) => ({
            label: formatValue(option.value, field),
            value: `option:${index}`,
        })),
        { label: t('mubox.cleanup.keep'), value: 'keep' },
        { label: t('mubox.cleanup.own'), value: 'own' },
    ];

    return (
        <ChangeRow
            current={current ?? formatValue(entry.current, field)}
            field={field}
            suggestion={
                <div className={styles.pick}>
                    <PickList data={data} entry={entry} field={field} onPick={onPick} pick={pick} />
                    {pick.kind === 'own' && (
                        <TextInput
                            aria-label={t('mubox.cleanup.ownPlaceholder')}
                            onChange={(event) =>
                                onPick({ kind: 'own', value: event.currentTarget.value })
                            }
                            placeholder={t('mubox.cleanup.ownPlaceholder')}
                            value={pick.value}
                        />
                    )}
                </div>
            }
        />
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
                    <img
                        alt=""
                        decoding="async"
                        key={attempt}
                        loading="lazy"
                        onError={() => setFailed(true)}
                        src={previewUrl(url)}
                    />
                ) : (
                    <Icon color="muted" icon="emptySongImage" />
                )}
            </span>
        </span>
    );
};

interface CoverRowProps {
    current?: string;
    entry: SongField;
    onPick: (pick: Pick) => void;
    pick: Pick;
    videoId: string;
}

/**
 * The cover, as a row like the others: the cover now, an arrow, then the picked one and its list:
 * each suggested cover, Keep, or a link to a picture of your own.
 */
const CoverRow = ({ current, entry, onPick, pick, videoId }: CoverRowProps) => {
    const { t } = useTranslation();
    const data = [
        ...entry.options.flatMap((option, index) => {
            const value = option.value as CoverValue;
            if (!value?.url) return [];
            const label = value.size
                ? t('mubox.cleanup.cover.suggestedSize', { size: value.size })
                : t('mubox.cleanup.cover.suggested');
            return [{ label, value: `option:${index}` }];
        }),
        { label: t('mubox.cleanup.keep'), value: 'keep' },
        { label: t('mubox.cleanup.cover.link'), value: 'own' },
    ];
    const url =
        pick.kind === 'option'
            ? ((entry.options[pick.index]?.value as CoverValue)?.url ?? null)
            : pick.kind === 'own'
              ? pick.value.trim() || null
              : null;

    return (
        <ChangeRow
            current={
                current ?? (
                    <CoverThumb cover={entry.current as CleanupCover | null} videoId={videoId} />
                )
            }
            field="cover"
            suggestion={
                <div className={styles.pick}>
                    {pick.kind !== 'keep' && <CoverPreview key={url ?? ''} url={url} />}
                    <PickList data={data} entry={entry} field="cover" onPick={onPick} pick={pick} />
                    {pick.kind === 'own' && (
                        <TextInput
                            aria-label={t('mubox.cleanup.cover.link')}
                            onChange={(event) =>
                                onPick({ kind: 'own', value: event.currentTarget.value })
                            }
                            placeholder={t('mubox.cleanup.cover.linkPlaceholder')}
                            value={pick.value}
                        />
                    )}
                </div>
            }
        />
    );
};

const ACOUSTID_STATES = [
    'bad_key',
    'error',
    'matched',
    'no_fpcalc',
    'no_key',
    'no_recording',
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
                detail: answer?.detail ?? '',
                score: answer?.score ?? 0,
            })}
        </Text>
    );
};

/** Look the card's songs up again; the new card (if any) takes this one's place. */
const useRecheck = (id: number) => {
    const { t } = useTranslation();
    const { enqueue, hide } = useReview();
    const [checking, setChecking] = useState(false);

    const recheck = async () => {
        setChecking(true);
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
            setChecking(false);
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

const NOTES = ['single', 'has genre', 'artist genre', 'title reading', 'unsure track'] as const;

const picksOf = (kept: Map<string, unknown>, item: SongReviewItem) =>
    (kept.get(`song-${item.id}-picks`) ?? {}) as Record<string, Pick>;

/** Apply or turn down what a song's card shows, with the picks made in its panel. */
const settleSong = (
    actions: ReviewActions,
    item: SongReviewItem,
    kind: ChangeKind | null,
    how: 'apply' | 'reject',
) => {
    const shown = visibleFields(item, kind);
    const only = shown.length === Object.keys(item.data.fields).length ? undefined : shown;
    actions.settle(item.id, shown, () =>
        how === 'apply'
            ? acceptReview(item.id, choiceOf(picksOf(actions.kept, item), shown), only)
            : rejectReview(item.id, false, only),
    );
};

/** How sure a song card is: its match's score, or its best suggestion's. */
const songScore = (item: SongReviewItem) =>
    item.data.match?.score ??
    Math.max(0, ...Object.values(item.data.fields).flatMap((f) => f.options.map((o) => o.score)));

const trackOf = (item: SongReviewItem) => {
    const value = item.data.fields.track?.options[0]?.value;
    return typeof value === 'number' ? value : null;
};

const firstText = (entry: SongField | undefined) => {
    const value = entry?.options[0]?.value;
    return typeof value === 'string' || typeof value === 'number' ? String(value) : null;
};

/** Album artist, year and how many songs, for an album's card and panel. */
const albumLine = (artist: null | string, year: null | string, count?: number) =>
    [artist, year?.slice(0, 4), count ? i18n.t('mubox.cleanup.card.songs', { count }) : null]
        .filter(Boolean)
        .join(' · ');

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
    const { failed, src } = useMuboxCoverSrc(videoId, { full: true });
    return <CardImage src={failed ? null : src} />;
};

interface GridCardProps {
    /** Shown on hover at the cover's bottom right. */
    actions?: ReactNode;
    badge: string;
    cover: ReactNode;
    onOpen: () => void;
    sub: string;
    title: string;
}

/** The library grid's card: the cover, a badge on it, the title and a line under it. A click opens the panel. */
const GridCard = ({ actions, badge, cover, onOpen, sub, title }: GridCardProps) => (
    <div
        className={`${cardStyles.container} ${cardStyles.poster} ${styles.gridCard}`}
        onClick={(event) => {
            if (!(event.target as HTMLElement).closest('a, button, input')) onOpen();
        }}
        onKeyDown={(event) => {
            if (event.key === 'Enter' && event.target === event.currentTarget) onOpen();
        }}
        role="button"
        tabIndex={0}
    >
        <div className={cardStyles.imageContainer}>
            {cover}
            <div className={styles.cardCorners}>
                <Badge className={styles.cardBadge} title={badge} tt="none">
                    {badge}
                </Badge>
            </div>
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
    filled,
    icon,
    label,
    onClick,
}: {
    filled?: boolean;
    icon: 'check' | 'x';
    label: string;
    onClick: () => void;
}) => (
    <ActionIcon
        aria-label={label}
        icon={icon}
        iconProps={{ size: 'lg' }}
        onClick={onClick}
        tooltip={{ label }}
        variant={filled ? 'filled' : 'default'}
    />
);

interface OpenProps {
    kind: ChangeKind | null;
    onOpen: () => void;
}

export const SongGridCard = memo(({ item, kind, onOpen }: OpenProps & { item: SongReviewItem }) => {
    const { t } = useTranslation();
    const actions = useReview();
    const shown = visibleFields(item, kind);
    if (shown.length === 0) return null;
    return (
        <GridCard
            actions={
                <>
                    <CardAction
                        icon="x"
                        label={t('mubox.cleanup.reject')}
                        onClick={() => settleSong(actions, item, kind, 'reject')}
                    />
                    <CardAction
                        filled
                        icon="check"
                        label={t('mubox.cleanup.apply')}
                        onClick={() => settleSong(actions, item, kind, 'apply')}
                    />
                </>
            }
            badge={`${t('mubox.cleanup.card.score', { score: songScore(item) })} · ${t(
                'mubox.cleanup.card.changes',
                { count: shown.length },
            )}`}
            cover={<SongCardImage videoId={item.video_id} />}
            onOpen={onOpen}
            sub={item.song.artist ?? ''}
            title={item.song.title || item.video_id}
        />
    );
});

export const GroupGridCard = memo(({ group, kind, onOpen }: OpenProps & { group: AlbumGroup }) => {
    const { t } = useTranslation();
    const actions = useReview();
    const { artist, cover, year } = groupInfo(group);
    const count = group.items.length;
    return (
        <GridCard
            actions={
                <CardAction
                    filled
                    icon="check"
                    label={t('mubox.cleanup.group.apply', { count })}
                    onClick={() =>
                        group.items.forEach((item) => settleSong(actions, item, kind, 'apply'))
                    }
                />
            }
            badge={t('mubox.cleanup.card.songs', { count })}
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
        />
    );
});

export const AlbumGridCard = memo(({ item, onOpen }: OpenProps & { item: AlbumReviewItem }) => {
    const { t } = useTranslation();
    const { settle } = useReview();
    const act = (action: 'apply' | 'keep') =>
        settle(item.id, null, () => acceptAlbumReview(item.id, action));
    return (
        <GridCard
            actions={
                <>
                    <CardAction
                        icon="x"
                        label={t('mubox.cleanup.album.keep')}
                        onClick={() => act('keep')}
                    />
                    <CardAction
                        filled
                        icon="check"
                        label={t('mubox.cleanup.album.apply')}
                        onClick={() => act('apply')}
                    />
                </>
            }
            badge={`${t('mubox.cleanup.card.score', { score: item.data.score })} · ${t(
                'mubox.cleanup.card.songs',
                { count: item.data.songs.length },
            )}`}
            cover={<SongCardImage videoId={item.video_id} />}
            onOpen={onOpen}
            sub={t('mubox.cleanup.album.was', {
                current: item.data.current ?? t('mubox.cleanup.noValue'),
            })}
            title={item.data.proposed}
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
    kind: ChangeKind | null;
    /** Inside an album's panel, under the song's own line: no head of its own. */
    nested?: boolean;
}

/**
 * Everything about one song's changes: why it waits, each field before and after with its choices, the
 * ids folded away, the releases that have the song, and its buttons.
 */
const SongPanel = ({ item, kind, nested }: SongPanelProps) => {
    const { t } = useTranslation();
    const actions = useReview();
    const { settle } = actions;
    const { checking, recheck } = useRecheck(item.id);
    const [picks, setPicks] = useKeptState<Record<string, Pick>>(`song-${item.id}-picks`, {});
    const all = item.data.fields;
    const every = Object.keys(all);
    const shown = visibleFields(item, kind);
    const ids = shown.filter((f) => fieldKind(f) === 'ids').sort(byOrder);
    const fields = shown.filter((f) => f !== 'cover' && fieldKind(f) !== 'ids').sort(byOrder);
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
                                {t(`mubox.cleanup.why.${via}`)} {item.data.match?.score}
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
                            title={item.song.title || item.video_id}
                            videoId={item.video_id}
                        >
                            <Text component="span" fw={500}>
                                {item.song.title || item.video_id}
                            </Text>
                        </SongLink>
                    }
                />
            )}

            <section className={styles.group}>
                <AcoustidNote answer={item.data.acoustid} />
                {notes.map((why) => (
                    <Text isMuted key={why} size="sm">
                        {t(`mubox.cleanup.whyNote.${why.replace(' ', '_')}`)}
                    </Text>
                ))}
            </section>

            {(shown.includes('cover') || fields.length > 0) && (
                <ChangeTable>
                    {shown.includes('cover') && (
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

            {ids.length > 0 && (
                <Accordion>
                    <Accordion.Item value="ids">
                        <Accordion.Control>
                            {t('mubox.cleanup.card.ids', { count: ids.length })}
                        </Accordion.Control>
                        <Accordion.Panel>
                            <ChangeTable>{rows(ids)}</ChangeTable>
                        </Accordion.Panel>
                    </Accordion.Item>
                </Accordion>
            )}

            <ReleaseChoice
                id={item.id}
                onChoose={(task) =>
                    settle(
                        item.id,
                        RELEASE_FIELDS.filter((f) => every.includes(f)),
                        task,
                    )
                }
                releases={item.data.releases ?? []}
            />

            <div className={styles.actions}>
                <RecheckButton checking={checking} onClick={recheck} />
                <Button
                    leftSection={<Icon icon="lock" />}
                    onClick={() => settle(item.id, every, () => rejectReview(item.id, true))}
                    variant="subtle"
                >
                    {t('mubox.cleanup.neverTouch')}
                </Button>
                <Button onClick={() => settleSong(actions, item, kind, 'reject')} variant="default">
                    {t('mubox.cleanup.reject')}
                </Button>
                <Button onClick={() => settleSong(actions, item, kind, 'apply')} variant="filled">
                    {t('mubox.cleanup.apply')}
                </Button>
            </div>
        </div>
    );
};

/** An album's songs in track order, each opening to its own changes, and one button for all of them. */
const GroupPanel = ({ group, kind }: { group: AlbumGroup; kind: ChangeKind | null }) => {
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
                        group.items.forEach((item) => settleSong(actions, item, kind, 'apply'))
                    }
                    variant="filled"
                >
                    {t('mubox.cleanup.group.apply', { count })}
                </Button>
            </div>
            <Accordion multiple>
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
                                        {item.song.title || item.video_id}
                                    </Text>
                                    <Text isMuted size="sm" truncate>
                                        {t('mubox.cleanup.card.changes', {
                                            count: visibleFields(item, kind).length,
                                        })}
                                    </Text>
                                </div>
                            </div>
                        </Accordion.Control>
                        <Accordion.Panel>
                            <SongPanel item={item} kind={kind} nested />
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
        settle(item.id, null, () => acceptAlbumReview(item.id, action));
    const songValues = (id: string) =>
        Object.entries(values?.[id] ?? {})
            .filter(([field]) => field !== 'album')
            .map(([field, value]) => `${fieldLabel(field)}: ${formatValue(value, field)}`);

    return (
        <div className={styles.panel}>
            <PanelHead
                badge={<Badge variant="outline">{item.data.score}</Badge>}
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
                            sub={[becomes, ...songValues(id)].filter(Boolean).join(' · ')}
                            title={track?.song ?? id}
                            videoId={id}
                        />
                    );
                })}
            </ul>
            <div className={styles.actions}>
                <RecheckButton checking={checking} onClick={recheck} />
                {blocked.length > 0 && (
                    <Button
                        leftSection={<Icon icon="lockOpen" />}
                        onClick={() => act('unlock')}
                        variant="default"
                    >
                        {t('mubox.cleanup.album.unlock')}
                    </Button>
                )}
                <Button onClick={() => act('keep')} variant="default">
                    {t('mubox.cleanup.album.keep')}
                </Button>
                <Button onClick={() => act('apply')} variant="filled">
                    {t('mubox.cleanup.album.apply')}
                </Button>
            </div>
        </div>
    );
};

/** The panel at the right for the card that was clicked; it closes once that card is settled. */
export const ReviewPanel = ({
    entry,
    kind,
    onClose,
}: {
    entry: null | ReviewEntry;
    kind: ChangeKind | null;
    onClose: () => void;
}) => (
    <Drawer onClose={onClose} opened={!!entry} position="right" size="xl">
        {entry?.type === 'group' && <GroupPanel group={entry.group} kind={kind} />}
        {entry?.type === 'item' && entry.item.kind === 'song' && (
            <SongPanel item={entry.item} kind={kind} />
        )}
        {entry?.type === 'item' && entry.item.kind === 'album' && <AlbumPanel item={entry.item} />}
    </Drawer>
);
