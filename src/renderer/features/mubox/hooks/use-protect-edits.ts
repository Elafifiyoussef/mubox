import { useCallback } from 'react';

import { addCleanupLock } from '/@/renderer/features/mubox/api/cleanup-api';
import { useMuboxAccess } from '/@/renderer/features/mubox/hooks/use-mubox-access';
import { resolveSongs } from '/@/renderer/features/mubox/lib/resolve-songs';
import { logger } from '/@/renderer/utils/logger';

/** The tag editor's keys (see tag-editor/utils/known-tags.ts) and the cleanup field each one is. */
const CLEANUP_FIELD: Record<string, string> = {
    acoustidId: 'acoustid_id',
    album: 'album',
    albumArtist: 'albumartist',
    albumArtistSort: 'albumartist_sort',
    artist: 'artist',
    ARTISTS: 'artists',
    artistSort: 'artist_sort',
    compilation: 'comp',
    date: 'date',
    discNumber: 'disc',
    genre: 'genre',
    isrc: 'isrc',
    musicbrainzArtistId: 'mb_artistid',
    musicbrainzReleaseArtistId: 'mb_albumartistid',
    musicbrainzReleaseGroupId: 'mb_releasegroupid',
    musicbrainzReleaseId: 'mb_albumid',
    musicbrainzTrackId: 'mb_trackid',
    title: 'title',
    trackNumber: 'track',
};

/**
 * Edit Metadata writes the files itself, so the cleanup would take a change made there for one made in
 * another app. After a save, the fields changed or emptied are locked as your edit.
 */
export const useProtectEdits = () => {
    const { isAdmin } = useMuboxAccess();

    return useCallback(
        async (songs: { path?: null | string }[], keys: string[], cover: boolean) => {
            if (!isAdmin) return;
            const fields = [
                ...new Set(keys.map((key) => CLEANUP_FIELD[key]).filter(Boolean)),
                ...(cover ? ['cover'] : []),
            ];
            if (!fields.length) return;
            try {
                const { ids } = await resolveSongs(songs);
                if (!ids.length) return;
                for (const field of fields) {
                    await addCleanupLock({ field, reason: 'edit', scope: 'field', video_ids: ids });
                }
            } catch (error) {
                logger.warn('Could not tell mubox about a tag edit', {
                    action: 'mubox_protect_edits_failed',
                    error: (error as Error).message,
                });
            }
        },
        [isAdmin],
    );
};
