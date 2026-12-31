import React, { useCallback, useState } from 'react';

import { logListening } from '/@/renderer/features/mubox/api/cleanup-api';
import { useMuboxAccess } from '/@/renderer/features/mubox/hooks/use-mubox-access';
import { createListeningTracker, ListenedSong } from '/@/renderer/features/mubox/lib/listening';
import { usePlayerEvents } from '/@/renderer/features/player/audio-player/hooks/use-player-events';
import { useAppStore, usePlayerStore } from '/@/renderer/store';
import { QueueSong } from '/@/shared/types/domain-types';

const send = (event: Parameters<typeof logListening>[0]) => {
    logListening(event).catch(() => {
        // listening data is a nice-to-have: a backend that cannot be reached loses the event
    });
};

/** null: no song, or one that isn't logged (a podcast, private mode). */
const logged = (song: QueueSong | undefined): ListenedSong | null =>
    !song?.id || !song._itemType.includes('song') || useAppStore.getState().privateMode
        ? null
        : {
              artist: song.artistName || null,
              durationSec: song.duration ? song.duration / 1000 : 0,
              id: song.id,
              title: song.name || null,
          };

/**
 * Listening data, stage 1 of the roadmap: a "play" when a song starts, then a "complete" or a
 * "skip" (with where it stopped) when the next one starts. Saved by mubox on this PC only; the
 * backend drops events while the setting is off, and nothing is sent in private mode.
 */
const useListeningLog = () => {
    // a song that plays without a change before it (restored at app start) is read from the player
    const [tracker] = useState(() =>
        createListeningTracker(send, () => logged(usePlayerStore.getState().getCurrentSong())),
    );

    const onCurrentSongChange = useCallback(
        (properties: { song: QueueSong | undefined }) =>
            tracker.songChanged(logged(properties.song)),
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

/** Not mounted in 2.0 (listening data comes in 2.1); does nothing unless this server has mubox. */
export const ListeningLogHook = () => {
    const { isSupported } = useMuboxAccess();
    if (!isSupported) return null;
    return React.createElement(ListeningLogInner);
};
