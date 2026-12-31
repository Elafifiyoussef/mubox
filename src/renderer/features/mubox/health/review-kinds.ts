import type { ReviewItem, SongReviewItem } from '/@/renderer/features/mubox/api/cleanup-api';

/**
 * The To review cards and their album groups: the songs of one album that get the same change share
 * one card, so one decision covers them all.
 */

type SongField = SongReviewItem['data']['fields'][string];

/** Codes for apps, not for people: the card folds them away. */
export const isIdField = (field: string) =>
    field === 'acoustid_id' || field === 'isrc' || field.startsWith('mb_');

/** The fields a person can see on a song card: ids are folded away and not counted. */
export const visibleFields = (item: SongReviewItem) =>
    Object.keys(item.data.fields).filter((field) => !isIdField(field));

/** How many changes a card shows. A move to the album's right edition only changes ids, but it is one change. */
export const changeCount = (item: SongReviewItem) => Math.max(visibleFields(item).length, 1);

/** A song card with only ids has nothing to look at, unless its match is unsure or it puts the song back on its
 * album's edition: then it says so. */
export const hasSomethingToShow = (item: SongReviewItem) =>
    visibleFields(item).length > 0 ||
    Object.values(item.data.fields).some(
        (field) => field.why === 'weak match' || field.why === 'other edition',
    );

export interface AlbumGroup {
    album: string;
    /** The changes every song of the group gets the same way. */
    fields: string[];
    items: SongReviewItem[];
}

export type ReviewEntry = { group: AlbumGroup; type: 'group' } | { item: ReviewItem; type: 'item' };

/** Fields that are each song's own, so they never go on an album group. */
const OWN = ['acoustid_id', 'disc', 'isrc', 'mb_trackid', 'title', 'track'];

const firstValue = (entry: SongField | undefined) =>
    entry?.options[0] ? JSON.stringify(entry.options[0].value) : null;

const albumOf = (item: SongReviewItem) => {
    const proposed = item.data.fields.album?.options[0]?.value;
    const name = typeof proposed === 'string' ? proposed : item.song.album;
    return name?.trim() || null;
};

/** The fields shown on every song of the group whose first suggestion is the same on all of them. */
const sharedFields = (items: SongReviewItem[]) => {
    const [first, ...rest] = items;
    return Object.keys(first.data.fields).filter((field) => {
        if (OWN.includes(field)) return false;
        const value = firstValue(first.data.fields[field]);
        return (
            value !== null && rest.every((item) => firstValue(item.data.fields[field]) === value)
        );
    });
};

/**
 * The cards in the list, in the order the backend gives them. Two or more songs of one album that
 * share a change become one group at the place of the first one.
 */
export const reviewEntries = (items: ReviewItem[]): ReviewEntry[] => {
    const shown = items.filter((item) => item.kind === 'album' || hasSomethingToShow(item));

    const byAlbum = new Map<string, SongReviewItem[]>();
    for (const item of shown) {
        if (item.kind !== 'song') continue;
        const album = albumOf(item);
        if (!album) continue;
        const key = album.toLocaleLowerCase();
        const songs = byAlbum.get(key);
        if (songs) songs.push(item);
        else byAlbum.set(key, [item]);
    }

    const groups = new Map<number, AlbumGroup>();
    const grouped = new Set<number>();
    for (const songs of byAlbum.values()) {
        if (songs.length < 2) continue;
        const fields = sharedFields(songs);
        if (fields.length === 0) continue;
        groups.set(songs[0].id, { album: albumOf(songs[0]) ?? '', fields, items: songs });
        for (const song of songs) grouped.add(song.id);
    }

    const entries: ReviewEntry[] = [];
    for (const item of shown) {
        const group = groups.get(item.id);
        if (group) entries.push({ group, type: 'group' });
        else if (!grouped.has(item.id)) entries.push({ item, type: 'item' });
    }
    return entries;
};
