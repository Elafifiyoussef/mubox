import { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '/@/renderer/api/query-keys';
import { eventEmitter } from '/@/renderer/events/event-emitter';
import {
    PlaySourceHint,
    resolvePlaySource,
    tagPlaySource,
} from '/@/renderer/features/mubox/lib/play-source';
import { AddToQueueType } from '/@/renderer/store';
import { LibraryItem, Song } from '/@/shared/types/domain-types';
import { Play } from '/@/shared/types/types';

interface Named {
    id?: string;
    items?: Named[];
    name?: string;
}

/** The songs don't know their playlist's name, but the page or the sidebar has loaded it. */
const playlistName = (queryClient: QueryClient, serverId: string, id: string) => {
    const loaded = queryClient.getQueriesData<Named>({
        queryKey: queryKeys.playlists.root(serverId),
    });
    for (const [, data] of loaded) {
        if (data?.id === id && data.name) return data.name;
        const found = Array.isArray(data?.items) && data.items.find((item) => item.id === id);
        if (found && found.name) return found.name;
    }
    return null;
};

/** Marks songs with where they were played from, right before they go in the queue. */
export const tagQueuedSongs = (
    queryClient: QueryClient,
    songs: Song[],
    {
        hint,
        itemIds,
        itemType,
        playSongId,
        type,
    }: {
        hint?: PlaySourceHint;
        itemIds?: string[];
        itemType?: LibraryItem;
        playSongId?: string;
        type: AddToQueueType;
    },
): Song[] => {
    if (songs.length === 0) return songs;
    const serverId = songs[0]._serverId;
    const source = resolvePlaySource({
        hint,
        itemIds,
        itemType,
        // HashRouter puts the route in location.hash, not pathname.
        route: window.location.hash.replace(/^#/, ''),
        songs,
    });
    if (source.type === 'playlist' && source.id && !source.name) {
        source.name = playlistName(queryClient, serverId, source.id);
    }

    const next = type === Play.NEXT || type === Play.NEXT_SHUFFLE;
    const last = type === Play.LAST || type === Play.LAST_SHUFFLE;
    if ((next || last) && source.type !== 'autodj') {
        eventEmitter.emit('QUEUE_ADDED', {
            id: itemIds ?? songs.map((song) => song.id),
            itemType: itemType ?? LibraryItem.SONG,
            queuedAs: next ? 'next' : 'last',
            serverId,
        });
    }
    return tagPlaySource(songs, source, { now: Date.now(), playSongId, playType: type });
};
