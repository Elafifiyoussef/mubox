import { queryOptions } from '@tanstack/react-query';

import { muboxFetch, muboxFetchBlob } from '/@/renderer/features/mubox/api/client';
import { muboxKeys } from '/@/renderer/features/mubox/api/mubox-api';

/**
 * Listening data (docs/mubox/PLAN-listening-data.md): saved by the user's own mubox backend, per user,
 * and never sent anywhere else.
 */

export interface ListeningBatch {
    actions: Record<string, unknown>[];
    app: string;
    device: string;
    plays: Record<string, unknown>[];
    songs: Record<string, unknown>[];
}

export interface ListeningSummary {
    first: null | number;
    last: null | number;
    on: boolean;
    plays: number;
}

export const listeningKeys = {
    summary: () => [...muboxKeys.all, 'listening', 'summary'] as const,
};

export const listeningQueries = {
    summary: () =>
        queryOptions({
            queryFn: ({ signal }) => muboxFetch<ListeningSummary>('/listening/summary', { signal }),
            queryKey: listeningKeys.summary(),
            refetchOnMount: 'always',
            retry: false,
        }),
};

export const sendListening = (batch: ListeningBatch) =>
    muboxFetch<{ refused: { id: string; reason: string }[]; saved: string[] }>('/listening/batch', {
        body: batch,
        method: 'POST',
    });

export const setListeningOn = (on: boolean) =>
    muboxFetch<{ on: boolean }>('/listening/settings', { body: { on }, method: 'PUT' });

/** `from`: Unix seconds, or everything without it. */
export const clearListening = (from?: number) =>
    muboxFetch<{ deleted: number }>('/listening', { method: 'DELETE', query: { from } });

/** Saves the listening data as a file through the browser's download. */
export const exportListening = async (format: 'csv' | 'json') => {
    const blob = await muboxFetchBlob('/listening/export', { format });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mubox-listening.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
};
