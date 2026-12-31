// Run: node --test --experimental-strip-types src/renderer/features/mubox/batch/refresh-feishin.test.ts
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import { refreshFeishin } from './refresh-feishin.ts';

const SERVER = 'server';
const page = (startIndex: number) =>
    [SERVER, 'songs', 'list', { limit: 100, sortBy: 'name', startIndex }] as const;
const COUNT = [SERVER, 'songs', 'count', { limit: 100, sortBy: 'name' }] as const;

/** Navidrome, which has 579 songs until a delete and its scan. */
const library = { songs: 579 };
const fetchPage = async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    return { items: [], totalRecordCount: library.songs };
};

/** Feishin's list count: read from a cached first page when there is one, else fetched (utils-list-count.ts). */
const countQuery = (client: QueryClient) => ({
    queryFn: async () => {
        const cached = client.getQueryData<{ totalRecordCount: number }>(page(0));
        if (cached) return cached.totalRecordCount;
        const result = await fetchPage();
        client.setQueryData(page(0), result);
        return result.totalRecordCount;
    },
    queryKey: COUNT,
    staleTime: 60 * 60 * 1000,
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

test('the Tracks number is right after a delete: a page kept by the infinite list is not counted again', async () => {
    library.songs = 579;
    const client = new QueryClient();
    // the infinite list fetches its pages with fetchQuery: kept in the cache, watched by nobody
    await client.fetchQuery({ queryFn: fetchPage, queryKey: page(0), staleTime: 15_000 });
    const count = new QueryObserver(client, countQuery(client));
    const stop = count.subscribe(() => {});
    await settle();
    assert.equal(count.getCurrentResult().data, 579);

    library.songs = 578;
    await refreshFeishin(client, 'mubox');
    await settle();
    assert.equal(count.getCurrentResult().data, 578);
    stop();
    client.clear();
});

test('the Tracks number is right after a delete: a shown first page is fetched again before the count', async () => {
    library.songs = 579;
    const client = new QueryClient();
    const list = new QueryObserver(client, { queryFn: fetchPage, queryKey: page(0) });
    const stopList = list.subscribe(() => {});
    const count = new QueryObserver(client, countQuery(client));
    const stopCount = count.subscribe(() => {});
    await settle();
    assert.equal(count.getCurrentResult().data, 579);

    library.songs = 578;
    await refreshFeishin(client, 'mubox');
    await settle();
    assert.equal(list.getCurrentResult().data?.totalRecordCount, 578);
    assert.equal(count.getCurrentResult().data, 578);
    stopList();
    stopCount();
    client.clear();
});

test("mubox's own data is left to its own refresh", async () => {
    const client = new QueryClient();
    client.setQueryData(['mubox', 'songs'], 1);
    client.setQueryData([SERVER, 'songs', 'detail'], 1);
    await refreshFeishin(client, 'mubox');
    assert.equal(client.getQueryState(['mubox', 'songs'])?.isInvalidated, false);
    assert.equal(client.getQueryState([SERVER, 'songs', 'detail'])?.isInvalidated, true);
    client.clear();
});
