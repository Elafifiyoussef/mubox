import { useQuery } from '@tanstack/react-query';
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import { useTranslation } from 'react-i18next';

import styles from './health.module.css';

import {
    AcceptResult,
    cleanupQueries,
    ReviewItem,
    useInvalidateCleanup,
} from '/@/renderer/features/mubox/api/cleanup-api';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { MuboxStateMessage } from '/@/renderer/features/mubox/components/mubox-state-message';
import { editedByCard, watchEditedSongs } from '/@/renderer/features/mubox/health/after-edit';
import { sourceLabel } from '/@/renderer/features/mubox/health/format';
import {
    AlbumGridCard,
    GroupGridCard,
    ReviewActions,
    ReviewContext,
    ReviewPanel,
    SongGridCard,
} from '/@/renderer/features/mubox/health/review-cards';
import { reviewEntries, ReviewEntry } from '/@/renderer/features/mubox/health/review-kinds';
import { Pagination } from '/@/shared/components/pagination/pagination';
import { Spinner } from '/@/shared/components/spinner/spinner';
import { toast } from '/@/shared/components/toast/toast';

type Hidden = Record<number, string[] | true>;

/** The cards as the page shows them: what was settled here is gone before the backend answers. */
const withoutHidden = (items: ReviewItem[], hidden: Hidden): ReviewItem[] =>
    items.flatMap((item) => {
        const gone = hidden[item.id];
        if (!gone) return [item];
        if (gone === true || item.kind !== 'song') return [];
        const fields = Object.fromEntries(
            Object.entries(item.data.fields).filter(([field]) => !gone.includes(field)),
        );
        if (Object.keys(fields).length === 0) return [];
        return [{ ...item, data: { ...item.data, fields } }];
    });

// the cards Recheck is looking at: kept outside the tab, so its buttons stay greyed out after a tab change
let checkingIds: ReadonlySet<number> = new Set();
const checkingListeners = new Set<() => void>();
const subscribeChecking = (listener: () => void) => {
    checkingListeners.add(listener);
    return () => checkingListeners.delete(listener);
};
// Recheck closes its card before the new one is made: until then the old card stays where it was
const lastSeen = new Map<number, { at: number; item: ReviewItem }>();
const setChecking = (id: number, on: boolean) => {
    const next = new Set(checkingIds);
    if (on) next.add(id);
    else {
        next.delete(id);
        lastSeen.delete(id);
    }
    checkingIds = next;
    checkingListeners.forEach((listener) => listener());
};

/** The cards' buttons: each card leaves at once and its request queues behind the others. */
const useReviewActions = (items: ReviewItem[] | undefined) => {
    const { t } = useTranslation();
    const invalidate = useInvalidateCleanup();
    const invalidateRef = useRef(invalidate);
    invalidateRef.current = invalidate;
    const queue = useRef<Promise<unknown>>(Promise.resolve());
    const pending = useRef(0);
    const [hidden, setHidden] = useState<Hidden>({});
    const [kept] = useState(() => new Map<string, unknown>());
    const checking = useSyncExternalStore(subscribeChecking, () => checkingIds);
    const itemsRef = useRef(items);
    itemsRef.current = items;

    const hide = useCallback((id: number, fields: null | string[]) => {
        setHidden((h) => {
            const was = h[id];
            if (was === true || !fields) return { ...h, [id]: true };
            return { ...h, [id]: [...new Set([...(was ?? []), ...fields])] };
        });
    }, []);

    const show = useCallback((id: number, fields: null | string[]) => {
        setHidden((h) => {
            const was = h[id];
            if (!was) return h;
            const next = { ...h };
            const left = was === true || !fields ? [] : was.filter((f) => !fields.includes(f));
            if (left.length > 0) next[id] = left;
            else delete next[id];
            return next;
        });
    }, []);

    const enqueue = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
        pending.current += 1;
        const next = queue.current.then(task);
        queue.current = next
            .catch(() => undefined)
            .finally(() => {
                pending.current -= 1;
                if (pending.current === 0) invalidateRef.current();
            });
        return next;
    }, []);

    const settle = useCallback(
        (id: number, fields: null | string[], task: () => Promise<unknown>) => {
            hide(id, fields);
            enqueue(task).then(
                (result) => {
                    const item = itemsRef.current?.find((i) => i.id === id);
                    if (item) watchEditedSongs(editedByCard(item));
                    const accepted = result as AcceptResult | undefined;
                    if (accepted?.held_fields?.length) {
                        show(id, accepted.held_fields);
                        toast.warn({ message: t('mubox.cleanup.titleHeld') });
                    }
                    const failed = accepted?.failed_fields;
                    if (failed?.length) {
                        show(id, failed);
                        // a typed link is named by its site, a source by its name
                        const cover = accepted?.cover_error;
                        const source =
                            cover?.source === 'you' ? cover.host : sourceLabel(cover?.source);
                        let message = source
                            ? t('mubox.cleanup.cover.downloadFailedFrom', { source })
                            : t('mubox.cleanup.cover.downloadFailed');
                        if (cover?.error === 'not a picture') {
                            message = source
                                ? t('mubox.cleanup.cover.notPictureFrom', { source })
                                : t('mubox.cleanup.cover.notPicture');
                        }
                        toast.warn({ message });
                    }
                },
                (error) => {
                    show(id, fields);
                    toast.error({ message: getMuboxErrorMessage(error) });
                },
            );
        },
        [enqueue, hide, show, t],
    );

    const actions = useMemo<ReviewActions>(
        () => ({ checking, enqueue, hide, kept, setChecking, settle }),
        [checking, enqueue, hide, kept, settle],
    );
    return { actions, hidden };
};

/** A group goes by its album, so it keeps its place (and its open panel) while its songs are settled. */
const entryKey = (entry: ReviewEntry) =>
    entry.type === 'group'
        ? `group-${entry.group.album.toLocaleLowerCase()}`
        : `${entry.item.kind}-${entry.item.id}`;

/** As many cards as a page of the library grid. */
const PAGE_SIZE = 100;

const CardGrid = ({
    entries,
    onOpen,
}: {
    entries: ReviewEntry[];
    onOpen: (key: string) => void;
}) => (
    <ul className={styles.cardGrid}>
        {entries.map((entry) => {
            const key = entryKey(entry);
            const open = () => onOpen(key);
            return (
                <li className={styles.cell} data-tour="health-card" key={key}>
                    {entry.type === 'group' ? (
                        <GroupGridCard group={entry.group} onOpen={open} />
                    ) : entry.item.kind === 'album' ? (
                        <AlbumGridCard item={entry.item} onOpen={open} />
                    ) : (
                        <SongGridCard item={entry.item} onOpen={open} />
                    )}
                </li>
            );
        })}
    </ul>
);

/**
 * Review cards: what each source suggests next to what the song has now; pick, type your own or
 * keep. The songs of an album that get the same change share a card.
 */
export const ReviewSection = () => {
    const { t } = useTranslation();
    const query = useQuery(cleanupQueries.review());
    const { actions, hidden } = useReviewActions(query.data?.items);
    const [page, setPage] = useState(0);
    const [opened, setOpened] = useState<null | string>(null);

    const items = useMemo(() => {
        const data = [...(query.data?.items ?? [])];
        data.forEach((item, at) => {
            if (actions.checking.has(item.id)) lastSeen.set(item.id, { at, item });
        });
        const shown = new Set(data.map((item) => item.id));
        for (const id of actions.checking) {
            const seen = lastSeen.get(id);
            if (seen && !shown.has(id)) data.splice(Math.min(seen.at, data.length), 0, seen.item);
        }
        return withoutHidden(data, hidden);
    }, [query.data, hidden, actions.checking]);
    const entries = useMemo(() => reviewEntries(items), [items]);
    const pageCount = Math.ceil(entries.length / PAGE_SIZE);
    const openEntry = entries.find((entry) => entryKey(entry) === opened) ?? null;

    // the last cards of the last page settled: show the page before it
    useEffect(() => {
        if (page > 0 && page >= pageCount) setPage(Math.max(pageCount - 1, 0));
    }, [page, pageCount]);

    // another page starts at its first card
    const top = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        top.current?.scrollIntoView({ block: 'start' });
    }, [page]);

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
        <ReviewContext.Provider value={actions}>
            <div className={styles.page} ref={top}>
                {entries.length === 0 ? (
                    <MuboxStateMessage
                        description={t('mubox.cleanup.empty.reviewHelp')}
                        icon="success"
                        title={t('mubox.cleanup.empty.review')}
                    />
                ) : (
                    <CardGrid
                        entries={entries.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)}
                        onOpen={setOpened}
                    />
                )}
                {pageCount > 1 && (
                    <Pagination
                        itemsPerPage={PAGE_SIZE}
                        onChange={setPage}
                        total={pageCount}
                        totalItemCount={entries.length}
                        value={page}
                    />
                )}
                <ReviewPanel entry={openEntry} onClose={() => setOpened(null)} />
            </div>
        </ReviewContext.Provider>
    );
};
