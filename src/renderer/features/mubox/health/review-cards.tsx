import i18n from 'i18next';
import {
    createContext,
    memo,
    MouseEvent,
    SetStateAction,
    useCallback,
    useContext,
    useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import listStyles from '../library/library.module.css';
import styles from './health.module.css';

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
import {
    ChangeRow,
    ChangeTable,
    CollapseButton,
    CoverThumb,
} from '/@/renderer/features/mubox/health/change-table';
import { fieldLabel, formatValue, sourceLabel } from '/@/renderer/features/mubox/health/format';
import { formatLength, SongLine } from '/@/renderer/features/mubox/health/lists';
import { RELEASE_FIELDS, ReleaseChoice } from '/@/renderer/features/mubox/health/release-choice';
import {
    AlbumGroup,
    ChangeKind,
    visibleFields,
} from '/@/renderer/features/mubox/health/review-kinds';
import { SongLink } from '/@/renderer/features/mubox/health/song-link';
import { Badge } from '/@/shared/components/badge/badge';
import { Button } from '/@/shared/components/button/button';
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

/** What a row's pick comes to, as text for its chip: the suggestion, the value now (Keep) or yours. */
const pickedText = (entry: SongField, field: string, pick: Pick) => {
    if (pick.kind === 'keep') return formatValue(entry.current, field);
    if (pick.kind === 'own') return pick.value.trim() || i18n.t('mubox.cleanup.ownPlaceholder');
    const value = entry.options[pick.index]?.value;
    if (field === 'cover') {
        const size = (value as CoverValue)?.size;
        return size
            ? i18n.t('mubox.cleanup.cover.suggestedSize', { size })
            : i18n.t('mubox.cleanup.cover.suggested');
    }
    return value === undefined ? '' : formatValue(value, field);
};

/** One change in a card's head, short: the field, what it has now and what it gets. */
const ChangeChip = ({ after, before, field }: { after: string; before: string; field: string }) => {
    const text = `${fieldLabel(field)}: ${before} → ${after}`;
    return (
        <Badge className={styles.chip} title={text} tt="none" variant="outline">
            {text}
        </Badge>
    );
};

/** A click on a card's head opens or closes it, unless it is on a link, a button or a list in it. */
const toggleFrom = (toggle: () => void) => (event: MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('a, button, input, [role="listbox"]')) return;
    toggle();
};

interface SongCardProps {
    item: SongReviewItem;
    /** The kind of change the filter shows; the card shows only those fields. */
    kind?: ChangeKind | null;
    /** Its new track number, in an album's track list. */
    number?: null | number | string;
}

/**
 * One song, one card: its cover, title and artist, each change as a chip under them, and Apply and
 * Turn down on the right. A click on the card opens every field with its choices, the releases that
 * have the song, and the search for another one.
 */
export const SongCard = memo(({ item, kind = null, number }: SongCardProps) => {
    const { t } = useTranslation();
    const { settle } = useReview();
    const { checking, recheck } = useRecheck(item.id);
    const keyOf = `song-${item.id}`;
    const [open, setOpen] = useKeptState(`${keyOf}-open`, false);
    const [picks, setPicks] = useKeptState<Record<string, Pick>>(`${keyOf}-picks`, {});
    const all = item.data.fields;
    const every = Object.keys(all);
    const shown = visibleFields(item, kind);
    if (shown.length === 0) return null;

    const fields = shown.filter((f) => f !== 'cover').sort(byOrder);
    const ordered = shown.includes('cover') ? ['cover', ...fields] : fields;
    const only = shown.length === every.length ? undefined : shown;
    const setPick = (field: string) => (pick: Pick) => setPicks((p) => ({ ...p, [field]: pick }));

    const act = (done: string[], task: () => Promise<unknown>) => {
        settle(item.id, done, task);
    };

    const via = item.data.match?.via;
    const notes = NOTES.filter((why) => Object.values(all).some((f) => f.why === why));

    return (
        <li className={styles.card}>
            <div className={styles.songHead} onClick={toggleFrom(() => setOpen((o) => !o))}>
                {number !== undefined && (
                    <span className={styles.trackNumber}>{number ?? '-'}</span>
                )}
                <span className={styles.bigCover}>
                    <MuboxCover videoId={item.video_id} />
                </span>
                <div className={styles.headText}>
                    <SongLink
                        names={(all.title?.options ?? []).map((o) =>
                            typeof o.value === 'string' ? o.value : null,
                        )}
                        title={item.song.title || item.video_id}
                        videoId={item.video_id}
                    >
                        <Text component="span" fw={500} truncate>
                            {item.song.title || item.video_id}
                        </Text>
                    </SongLink>
                    <Text isMuted size="sm" truncate>
                        {[item.song.artist, item.song.album].filter(Boolean).join(' - ')}
                    </Text>
                    <div className={styles.chips}>
                        {ordered.map((field) => (
                            <ChangeChip
                                after={pickedText(all[field], field, picks[field] ?? FIRST)}
                                before={formatValue(all[field].current, field)}
                                field={field}
                                key={field}
                            />
                        ))}
                    </div>
                </div>
                <div className={styles.headEnd}>
                    {via && (
                        <Badge variant="outline">
                            {t(`mubox.cleanup.why.${via}`)} {item.data.match?.score}
                        </Badge>
                    )}
                    <Button
                        onClick={() => act(shown, () => rejectReview(item.id, false, only))}
                        variant="default"
                    >
                        {t('mubox.cleanup.reject')}
                    </Button>
                    <Button
                        onClick={() =>
                            act(shown, () => acceptReview(item.id, choiceOf(picks, shown), only))
                        }
                        variant="filled"
                    >
                        {t('mubox.cleanup.apply')}
                    </Button>
                    <CollapseButton onToggle={() => setOpen((o) => !o)} open={open} />
                </div>
            </div>

            {open && (
                <section className={styles.group}>
                    <AcoustidNote answer={item.data.acoustid} />
                    {notes.map((why) => (
                        <Text isMuted key={why} size="sm">
                            {t(`mubox.cleanup.whyNote.${why.replace(' ', '_')}`)}
                        </Text>
                    ))}
                </section>
            )}

            {open && (
                <section className={styles.group}>
                    <ChangeTable>
                        {shown.includes('cover') && (
                            <CoverRow
                                entry={all.cover}
                                onPick={setPick('cover')}
                                pick={picks.cover ?? FIRST}
                                videoId={item.video_id}
                            />
                        )}
                        {fields.map((field) => (
                            <FieldRow
                                entry={all[field]}
                                field={field}
                                key={field}
                                onPick={setPick(field)}
                                pick={picks[field] ?? FIRST}
                            />
                        ))}
                    </ChangeTable>
                </section>
            )}

            {open && (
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
            )}

            {open && (
                <div className={styles.actions}>
                    <RecheckButton checking={checking} onClick={recheck} />
                    <Button
                        leftSection={<Icon icon="lock" />}
                        onClick={() => act(every, () => rejectReview(item.id, true))}
                        variant="subtle"
                    >
                        {t('mubox.cleanup.neverTouch')}
                    </Button>
                </div>
            )}
        </li>
    );
});

/** A big cover box: the picture at `url`, or the song's own cover. */
const AlbumCover = ({ url, videoId }: { url?: null | string; videoId: string }) => (
    <span className={styles.albumCover}>
        {url ? (
            <img alt="" decoding="async" loading="lazy" src={previewUrl(url)} />
        ) : (
            <MuboxCover videoId={videoId} />
        )}
    </span>
);

const firstText = (entry: SongField | undefined) => {
    const value = entry?.options[0]?.value;
    return typeof value === 'string' || typeof value === 'number' ? String(value) : null;
};

/** What a song's album card says beside its name: album artist, year and how many songs. */
const albumLine = (artist: null | string, year: null | string, count: number) =>
    [artist, year?.slice(0, 4), i18n.t('mubox.cleanup.card.songs', { count })]
        .filter(Boolean)
        .join(' · ');

/** An album rename, as an album card: the album, then its songs as a track list with their new tracks. */
export const AlbumCard = memo(({ item }: { item: AlbumReviewItem }) => {
    const { t } = useTranslation();
    const { settle } = useReview();
    const { checking, recheck } = useRecheck(item.id);
    const [open, setOpen] = useKeptState(`album-${item.id}-open`, true);
    const { blocked, by, current, proposed, songs, split, tracks, values } = item.data;
    const firstValues = values?.[songs[0]] ?? {};
    const artist = typeof firstValues.albumartist === 'string' ? firstValues.albumartist : null;
    const year = typeof firstValues.date === 'string' ? firstValues.date : null;

    const act = (action: 'apply' | 'keep' | 'unlock') => {
        settle(item.id, null, () => acceptAlbumReview(item.id, action));
    };

    const songValues = (id: string) =>
        Object.entries(values?.[id] ?? {})
            .filter(([field]) => field !== 'album')
            .map(([field, value]) => `${fieldLabel(field)}: ${formatValue(value, field)}`);

    return (
        <li className={styles.card}>
            <div className={styles.songHead} onClick={toggleFrom(() => setOpen((o) => !o))}>
                <AlbumCover videoId={item.video_id} />
                <div className={styles.headText}>
                    <Text fw={500}>
                        {t('mubox.cleanup.album.title', { current: current ?? '', proposed })}
                    </Text>
                    <Text isMuted size="sm" truncate>
                        {albumLine(artist, year, songs.length)}
                    </Text>
                </div>
                <div className={styles.headEnd}>
                    <Badge variant="outline">{item.data.score}</Badge>
                    <Button onClick={() => act('keep')} variant="default">
                        {t('mubox.cleanup.album.keep')}
                    </Button>
                    <Button onClick={() => act('apply')} variant="filled">
                        {t('mubox.cleanup.album.apply')}
                    </Button>
                    <CollapseButton onToggle={() => setOpen((o) => !o)} open={open} />
                </div>
            </div>

            {open && (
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
            )}

            {open && (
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
            )}

            {open && (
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
                </div>
            )}
        </li>
    );
});

const trackOf = (item: SongReviewItem) => {
    const value = item.data.fields.track?.options[0]?.value;
    return typeof value === 'number' ? value : null;
};

/**
 * The songs of one album that get the same changes, as an album card: the album as it will be, and
 * under it each song's own card in track order. Apply all applies what each song's card shows.
 */
export const AlbumGroupCard = memo(
    ({ group, kind }: { group: AlbumGroup; kind: ChangeKind | null }) => {
        const { t } = useTranslation();
        const { kept, settle } = useReview();
        const [first] = group.items;
        const [open, setOpen] = useKeptState(`group-${first.id}-open`, true);
        const count = group.items.length;
        const fieldOf = (name: string) =>
            group.items.map((item) => item.data.fields[name]).find(Boolean);
        const artist =
            firstText(fieldOf('albumartist')) ??
            [...new Set(group.items.map((item) => item.song.artist).filter(Boolean))].join(', ');
        const cover = (fieldOf('cover')?.options[0]?.value as CoverValue)?.url ?? null;
        const items = [...group.items].sort(
            (a, b) => (trackOf(a) ?? Infinity) - (trackOf(b) ?? Infinity),
        );

        const applyAll = () => {
            for (const item of group.items) {
                const shown = visibleFields(item, kind);
                const picks = (kept.get(`song-${item.id}-picks`) ?? {}) as Record<string, Pick>;
                const only =
                    shown.length === Object.keys(item.data.fields).length ? undefined : shown;
                settle(item.id, shown, () => acceptReview(item.id, choiceOf(picks, shown), only));
            }
        };

        return (
            <li className={styles.card}>
                <div className={styles.songHead} onClick={toggleFrom(() => setOpen((o) => !o))}>
                    <AlbumCover url={cover} videoId={first.video_id} />
                    <div className={styles.headText}>
                        <Text fw={500} truncate>
                            {group.album}
                        </Text>
                        <Text isMuted size="sm" truncate>
                            {albumLine(artist || null, firstText(fieldOf('date')), count)}
                        </Text>
                        <Text isMuted size="sm">
                            {t('mubox.cleanup.group.cards')}
                        </Text>
                    </div>
                    <div className={styles.headEnd}>
                        <Button onClick={applyAll} variant="filled">
                            {t('mubox.cleanup.group.apply', { count })}
                        </Button>
                        <CollapseButton onToggle={() => setOpen((o) => !o)} open={open} />
                    </div>
                </div>

                {open && (
                    <ul className={styles.cardList}>
                        {items.map((item) => (
                            <SongCard
                                item={item}
                                key={item.id}
                                kind={kind}
                                number={trackOf(item)}
                            />
                        ))}
                    </ul>
                )}
            </li>
        );
    },
    // the list makes a new group each time it is read; the same songs draw the same card
    (a, b) =>
        a.kind === b.kind &&
        a.group.album === b.group.album &&
        a.group.items.length === b.group.items.length &&
        a.group.items.every((item, index) => item === b.group.items[index]),
);
