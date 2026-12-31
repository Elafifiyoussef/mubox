import { useEffect, useState } from 'react';

import { muboxFetchBlob } from '/@/renderer/features/mubox/api/client';
import { useCoverVersion } from '/@/renderer/features/mubox/lib/cover-version';

/**
 * Covers are loaded with the same sign-in header as every other mubox call and shown from a local
 * blob URL. An <img src> pointing at the server could only authenticate with a cookie, which a
 * desktop app on another origin does not send, and a cross-origin image would also taint the cover
 * editor's canvas.
 */
const loaded = new Map<string, Promise<string>>();
const MAX_PARALLEL = 6;
let running = 0;
const waiting: (() => void)[] = [];

/** Twice a card's width, so it stays sharp on a 2x screen. */
export const COVER_THUMB = 480;

/** The 2.5rem tile of a list row, sharp up to 3x screens and light to draw in a long list. */
export const COVER_TILE = 128;

const turn = async <T>(task: () => Promise<T>): Promise<T> => {
    if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
    running += 1;
    try {
        return await task();
    } finally {
        running -= 1;
        waiting.shift()?.();
    }
};

/** Decoded off the main thread; a cover already small enough, or one that can't be read, is kept as it is. */
const shrink = async (blob: Blob, width: number): Promise<Blob> => {
    try {
        const bitmap = await createImageBitmap(blob);
        if (bitmap.width <= width * 1.25) {
            bitmap.close();
            return blob;
        }
        const height = Math.round((bitmap.height * width) / bitmap.width);
        const canvas = new OffscreenCanvas(width, height);
        const context = canvas.getContext('2d');
        if (!context) {
            bitmap.close();
            return blob;
        }
        context.imageSmoothingQuality = 'high';
        context.drawImage(bitmap, 0, 0, width, height);
        bitmap.close();
        return await canvas.convertToBlob({ quality: 0.85, type: 'image/jpeg' });
    } catch {
        return blob;
    }
};

/** A picture asked for once, as a local URL. */
const blobUrl = (key: string, load: () => Promise<Blob>): Promise<string> => {
    let promise = loaded.get(key);
    if (!promise) {
        promise = turn(load).then((blob) => URL.createObjectURL(blob));
        // a failure (no cover yet, server down) is not remembered
        promise.catch(() => loaded.delete(key));
        loaded.set(key, promise);
    }
    return promise;
};

const coverBlobUrl = (videoId: string, version: string, width?: number): Promise<string> => {
    return blobUrl(`${videoId}|${version}|${width ?? 'full'}`, async () => {
        const blob = await muboxFetchBlob(`/tracks/${encodeURIComponent(videoId)}/cover`, {
            v: version || undefined,
        });
        return width ? shrink(blob, width) : blob;
    });
};

/** The cover a Library Health change replaced, from the copy kept for undo; null until loaded or when gone. */
export const useOldCoverSrc = (changeId: number | undefined) => {
    const [state, setState] = useState<{ id?: number; src: null | string }>({ src: null });
    useEffect(() => {
        if (changeId === undefined) return undefined;
        let active = true;
        blobUrl(`change|${changeId}`, () =>
            muboxFetchBlob(`/cleanup/changes/${changeId}/cover`),
        ).then(
            (src) => active && setState({ id: changeId, src }),
            () => active && setState({ id: changeId, src: null }),
        );
        return () => {
            active = false;
        };
    }, [changeId]);
    return state.id === changeId ? state.src : null;
};

/**
 * The track's current cover as a local URL: `src` once loaded, `failed` when it has none. `width`: a copy
 * made that wide; without it, the picture as it is.
 */
export const useMuboxCoverSrc = (videoId: string | undefined, width?: number) => {
    const version = useCoverVersion(videoId ?? '');
    const [state, setState] = useState<{ failed: boolean; key: string; src: null | string }>({
        failed: false,
        key: '',
        src: null,
    });
    const key = `${videoId}|${version}|${width ?? 'full'}`;

    useEffect(() => {
        if (!videoId) return undefined;
        let active = true;
        coverBlobUrl(videoId, version, width).then(
            (src) => active && setState({ failed: false, key, src }),
            () => active && setState({ failed: true, key, src: null }),
        );
        return () => {
            active = false;
        };
    }, [key, version, videoId, width]);

    // a state from an older version of the cover is not shown
    return state.key === key ? state : { failed: false, key, src: null };
};
