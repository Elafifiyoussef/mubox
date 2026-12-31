import type { Query, QueryClient } from '@tanstack/react-query';

// Feishin keys its server data as [serverId, resource, kind, ...]
const FEISHIN_RESOURCES = new Set([
    'albumArtists',
    'albums',
    'artists',
    'genres',
    'playlists',
    'search',
    'songs',
]);

/**
 * Feishin's lists, then their counts. A count is read from a cached first page when there is one
 * (api/utils-list-count.ts) and then kept for an hour, so no old page may be left for it to read.
 */
export async function refreshFeishin(queryClient: QueryClient, muboxRoot: string) {
    const isFeishin = (query: Query) =>
        query.queryKey[0] !== muboxRoot &&
        typeof query.queryKey[1] === 'string' &&
        FEISHIN_RESOURCES.has(query.queryKey[1]);
    const isCount = (query: Query) => query.queryKey[2] === 'count';

    // pages nobody shows (the infinite lists' own cache) would only be refetched once they are shown again
    queryClient.removeQueries({
        predicate: (query) => isFeishin(query) && query.queryKey[2] === 'list',
        type: 'inactive',
    });
    await queryClient.invalidateQueries({
        predicate: (query) => isFeishin(query) && !isCount(query),
    });
    await queryClient.invalidateQueries({
        predicate: (query) => isFeishin(query) && isCount(query),
    });
}
