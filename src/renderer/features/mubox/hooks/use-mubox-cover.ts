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

/** The width of a cover drawn on a card or a row: twice a card's width, so it stays sharp on a 2x screen. */
export const COVER_THUMB = 480;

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

/**
 * A smaller copy of a cover (`width` pixels wide), so a page of cards decodes and draws small pictures. The picture
 * is decoded off the main thread (createImageBitmap); one already small enough, or one that can't be read, is kept
 * as it is.
 */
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

const coverBlobUrl = (videoId: string, version: string, width?: number): Promise<string> => {
    const key = `${videoId}|${version}|${width ?? 'full'}`;
    let promise = loaded.get(key);
    if (!promise) {
        promise = turn(() =>
            muboxFetchBlob(`/tracks/${encodeURIComponent(videoId)}/cover`, {
                v: version || undefined,
            }),
        )
            .then((blob) => (width ? shrink(blob, width) : blob))
            .then((blob) => URL.createObjectURL(blob));
        // a failure (no cover yet, server down) is not remembered
        promise.catch(() => loaded.delete(key));
        loaded.set(key, promise);
    }
    return promise;
};

/**
 * The track's current cover as a local URL: `src` once loaded, `failed` when it has none. With `width`, a smaller
 * copy that wide (cards and rows use COVER_THUMB).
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
