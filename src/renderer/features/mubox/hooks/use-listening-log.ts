import React, { useCallback, useState } from 'react';

import { logListening } from '/@/renderer/features/mubox/api/cleanup-api';
import { useMuboxAccess } from '/@/renderer/features/mubox/hooks/use-mubox-access';
import { createListeningTracker } from '/@/renderer/features/mubox/lib/listening';
import { usePlayerEvents } from '/@/renderer/features/player/audio-player/hooks/use-player-events';
import { useAppStore } from '/@/renderer/store';
import { QueueSong } from '/@/shared/types/domain-types';

const send = (event: Parameters<typeof logListening>[0]) => {
    logListening(event).catch(() => {
        // listening data is a nice-to-have: a backend that cannot be reached loses the event
    });
};

/**
 * Listening data, stage 1 of the roadmap: a "play" when a song starts, then a "complete" or a
 * "skip" (with where it stopped) when the next one starts. Saved by mubox on this PC only; the
 * backend drops events while the setting is off, and nothing is sent in private mode.
 */
const useListeningLog = () => {
    const [tracker] = useState(() => createListeningTracker(send));

    const onCurrentSongChange = useCallback(
        (properties: { song: QueueSong | undefined }) => {
            const song = properties.song;
            if (
                !song?.id ||
                !song._itemType.includes('song') ||
                useAppStore.getState().privateMode
            ) {
                tracker.songChanged(null);
                return;
            }
            tracker.songChanged({
                durationSec: song.duration ? song.duration / 1000 : 0,
                id: song.id,
            });
        },
        [tracker],
    );

    const onPlayerProgress = useCallback(
        (properties: { timestamp: number }, prev: { timestamp: number }) =>
            tracker.progress(properties.timestamp, prev.timestamp),
        [tracker],
    );

    const onPlayerSeekToTimestamp = useCallback(
        (properties: { timestamp: number }) => tracker.seeked(properties.timestamp),
        [tracker],
    );

    const onPlayerRepeated = useCallback(() => tracker.repeated(), [tracker]);

    usePlayerEvents(
        { onCurrentSongChange, onPlayerProgress, onPlayerRepeated, onPlayerSeekToTimestamp },
        [onCurrentSongChange, onPlayerProgress, onPlayerRepeated, onPlayerSeekToTimestamp],
    );
};

const ListeningLogInner = () => {
    useListeningLog();
    return null;
};

/** Mounted next to the scrobble hook; does nothing unless this server has mubox. */
export const ListeningLogHook = () => {
    const { isSupported } = useMuboxAccess();
    if (!isSupported) return null;
    return React.createElement(ListeningLogInner);
};
