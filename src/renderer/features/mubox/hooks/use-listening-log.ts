import isElectron from 'is-electron';
import { nanoid } from 'nanoid/non-secure';
import React, { useCallback, useEffect } from 'react';

import packageJson from '../../../../../package.json';

import { eventEmitter } from '/@/renderer/events/event-emitter';
import {
    PlaylistSongsChangedEventPayload,
    QueueAddedEventPayload,
} from '/@/renderer/events/events';
import { isMuboxError } from '/@/renderer/features/mubox/api/client';
import { sendListening } from '/@/renderer/features/mubox/api/listening-api';
import { useMuboxAccess } from '/@/renderer/features/mubox/hooks/use-mubox-access';
import {
    createListeningTracker,
    ListenedEntry,
    ListenedPlay,
} from '/@/renderer/features/mubox/lib/listening';
import { createListeningOutbox, OutboxItem } from '/@/renderer/features/mubox/lib/listening-outbox';
import { wasPicked } from '/@/renderer/features/mubox/lib/play-source';
import { usePlayerEvents } from '/@/renderer/features/player/audio-player/hooks/use-player-events';
import { useAppStore, usePlayerStore, useSettingsStore } from '/@/renderer/store';
import { useAuthStore } from '/@/renderer/store/auth.store';
import { logger } from '/@/renderer/utils/logger';
import { LibraryItem, QueueSong } from '/@/shared/types/domain-types';
import { PlayerShuffle, PlayerStatus, PlayerStyle, PlayerType } from '/@/shared/types/types';

/**
 * Listening data (docs/mubox/PLAN-listening-data.md): what was played, for how long and from where, saved by
 * the user's own mubox backend. The tracker (lib/listening.ts) decides what a play is, the outbox keeps it
 * until the backend has it, and this file joins both to the player.
 */

interface Entry extends ListenedEntry {
    song: QueueSong;
}

const CHECKPOINT_SEC = 10;
const DEVICE_KEY = 'store_mubox_device';
/** An album or a list added at once is one act: more songs than this add nothing. */
const MAX_ACTION_ITEMS = 100;
const SYNC_MS = 60_000;
const VOLUME_UP_BY = 10;
const WINDOW_KEY = 'mubox_window';

const nowSec = () => Math.floor(Date.now() / 1000);

const savedId = (storage: Storage, key: string) => {
    const id = storage.getItem(key) ?? nanoid();
    storage.setItem(key, id);
    return id;
};

/** Minutes to add to UTC for the user's local time then. */
const tzMinutes = (sec: number) => -new Date(sec * 1000).getTimezoneOffset();

const currentAccount = () => {
    const server = useAuthStore.getState().currentServer;
    return server?.userId ? { server: server.id, user: server.userId } : null;
};

/** null: no song, or one that isn't logged (a podcast, another server's song, private mode). */
const logged = (song: QueueSong | undefined): Entry | null =>
    !song?.id ||
    !song._itemType.toLowerCase().includes('song') ||
    song._serverId !== currentAccount()?.server ||
    useAppStore.getState().privateMode
        ? null
        : {
              durationSec: song.duration ? song.duration / 1000 : 0,
              id: song.id,
              song,
              uid: song._uniqueId,
          };

const OUTPUTS: Partial<Record<PlayerType, string>> = {
    [PlayerType.DLNA]: 'dlna',
    [PlayerType.JUKEBOX]: 'jukebox',
};

const playItem = (play: ListenedPlay, { song }: Entry): null | OutboxItem => {
    const account = currentAccount();
    if (!account || account.server !== song._serverId) return null;
    const { player } = usePlayerStore.getState();
    const source = song._playSource;
    return {
        ...account,
        data: {
            ...play,
            output: OUTPUTS[useSettingsStore.getState().playback.type] ?? 'local',
            queued_as: source?.queued_as ?? null,
            repeat: player.repeat,
            shuffle: player.shuffle !== PlayerShuffle.NONE,
            source_id: source?.id ?? null,
            source_name: source?.name ?? null,
            source_type: source?.type ?? 'unknown',
            speed: player.speed,
            tz_min: tzMinutes(play.started_at),
        },
        kind: 'play',
        song: {
            album: song.album,
            album_artist: song.albumArtistName || null,
            album_id: song.albumId || null,
            artists: song.artists.map(({ id, name }) => ({ id, name })),
            duration: play.duration,
            genres: song.genres.map((genre) => genre.name),
            // only used to find mubox's own id for the song, not saved
            path: song.path,
            song_id: song.id,
            title: song.name,
            year: song.releaseYear ?? null,
        },
    };
};

const post = async (items: OutboxItem[]): Promise<string[]> => {
    const songs = new Map(items.flatMap(({ song }) => (song ? [[song.song_id, song]] : [])));
    const { refused, saved } = await sendListening({
        actions: items.filter((item) => item.kind === 'action').map((item) => item.data),
        app: packageJson.version,
        device: savedId(localStorage, DEVICE_KEY),
        plays: items.filter((item) => item.kind === 'play').map((item) => item.data),
        songs: [...songs.values()],
    });
    const wrong = refused.filter(({ reason }) => reason !== 'off');
    if (wrong.length > 0) logger.warn('Listening data refused by mubox', { refused: wrong });
    return [...saved, ...refused.map(({ id }) => id)];
};

const isUnreadable = (error: unknown) =>
    isMuboxError(error) && (error.status === 400 || error.status === 422);

/** One entry the backend can't read must not hold back all the others: then they go one by one. */
const send = async (items: OutboxItem[]): Promise<string[]> => {
    try {
        return await post(items);
    } catch (error) {
        if (!isUnreadable(error)) throw error;
    }
    const done: string[] = [];
    for (const item of items) {
        try {
            done.push(...(await post([item])));
        } catch (error) {
            if (!isUnreadable(error)) throw error;
            logger.warn('Listening data dropped: mubox cannot read it', { error });
            done.push(item.data.id);
        }
    }
    return done;
};

const createRecorder = () => {
    const outbox = createListeningOutbox({
        alone: isElectron(),
        log: (message, meta) => logger.warn(message, meta),
        now: nowSec,
        send,
        storage: localStorage,
        window: savedId(sessionStorage, WINDOW_KEY),
    });

    const sync = () => {
        const account = currentAccount();
        if (!account) return;
        outbox.sync(account).catch((error) => {
            // it stays in the outbox and goes with the next one
            logger.debug('Listening data not sent yet', { error });
        });
    };

    const add = (item: null | OutboxItem) => {
        if (!item) return;
        outbox.add(item);
        sync();
    };

    const lost = outbox.collectLost(true)?.data as ListenedPlay | undefined;

    const tracker = createListeningTracker<Entry>({
        current: () => logged(usePlayerStore.getState().getCurrentSong()),
        defer: (settle) => setTimeout(settle, 0),
        finished: (play, entry) => add(playItem(play, entry)),
        id: nanoid,
        now: nowSec,
        picked: ({ song }) => wasPicked(song, Date.now()),
        resume: () => lost ?? null,
        tail: () => {
            const { crossfadeDuration, transitionType } = usePlayerStore.getState().player;
            return transitionType === PlayerStyle.CROSSFADE ? crossfadeDuration : 0;
        },
    });

    let checkedAt = 0;
    const checkpoint = () => {
        if (nowSec() - checkedAt < CHECKPOINT_SEC) return;
        checkedAt = nowSec();
        const open = tracker.snapshot();
        outbox.setOpen(open && playItem(open.play, open.entry));
    };

    const act = (
        action: string,
        serverId: string,
        itemType: string,
        ids: string[],
        more: { target_id?: string; value?: null | number } = {},
    ) => {
        const account = currentAccount();
        if (account?.server !== serverId || useAppStore.getState().privateMode) return;
        const at = nowSec();
        for (const itemId of ids.slice(0, MAX_ACTION_ITEMS)) {
            outbox.add({
                ...account,
                data: {
                    action,
                    at,
                    id: nanoid(),
                    item_id: itemId,
                    item_type: itemType,
                    play_id: tracker.playId(),
                    target_id: more.target_id ?? null,
                    tz_min: tzMinutes(at),
                    value: more.value ?? null,
                },
                kind: 'action',
            });
        }
        sync();
    };

    return { act, checkpoint, collectLost: () => outbox.collectLost(false), sync, tracker };
};

let recorder: null | ReturnType<typeof createRecorder> = null;
const getRecorder = () => (recorder ??= createRecorder());

/** A song in the queue or a playlist is the song; an album artist is the artist. */
const actionItem = (type: LibraryItem): string => {
    if (type.toLowerCase().includes('song')) return 'song';
    return type === LibraryItem.ALBUM_ARTIST ? 'artist' : type;
};

const useListeningLog = () => {
    const { act, checkpoint, collectLost, sync, tracker } = getRecorder();

    useEffect(() => {
        tracker.watch();
        sync();
        const timer = setInterval(() => {
            collectLost();
            sync();
        }, SYNC_MS);
        const stopWatching = useAppStore.subscribe((state, prev) => {
            if (state.privateMode === prev.privateMode) return;
            if (state.privateMode) tracker.unlog();
            else tracker.watch();
        });
        return () => {
            clearInterval(timer);
            stopWatching();
            tracker.unlog();
        };
    }, [collectLost, sync, tracker]);

    useEffect(() => {
        const queueAdded = ({ id, itemType, queuedAs, serverId }: QueueAddedEventPayload) =>
            act(`queue_${queuedAs}`, serverId, actionItem(itemType), id);
        const playlistChanged = (change: PlaylistSongsChangedEventPayload) =>
            act(`playlist_${change.change}`, change.serverId, 'song', change.songId, {
                target_id: change.playlistId,
            });
        eventEmitter.on('QUEUE_ADDED', queueAdded);
        eventEmitter.on('PLAYLIST_SONGS_CHANGED', playlistChanged);
        return () => {
            eventEmitter.off('QUEUE_ADDED', queueAdded);
            eventEmitter.off('PLAYLIST_SONGS_CHANGED', playlistChanged);
        };
    }, [act]);

    const volume = React.useRef({ done: false, from: 0, playId: '' });
    const onPlayerVolume = useCallback(
        (properties: { volume: number }, prev: { volume: number }) => {
            const playId = tracker.playId();
            const song = usePlayerStore.getState().getCurrentSong();
            if (!playId || !song) return;
            if (volume.current.playId !== playId) {
                volume.current = { done: false, from: prev.volume, playId };
            }
            if (volume.current.done || properties.volume - volume.current.from < VOLUME_UP_BY) {
                return;
            }
            volume.current.done = true;
            act('volume_up', song._serverId, 'song', [song.id], { value: properties.volume });
        },
        [act, tracker],
    );

    usePlayerEvents(
        {
            onCurrentSongChange: ({ song }) => tracker.songChanged(logged(song)),
            onMediaNext: () => tracker.moved('next'),
            onMediaPrev: () => tracker.moved('previous'),
            onPlayerPlay: () => tracker.moved('picked'),
            onPlayerProgress: ({ timestamp }, prev) => {
                tracker.progress(timestamp, prev.timestamp);
                checkpoint();
            },
            onPlayerRepeated: () => tracker.repeated(),
            onPlayerSeekToTimestamp: ({ timestamp }) => tracker.seeked(timestamp),
            onPlayerStatus: ({ status }) => {
                if (status === PlayerStatus.PAUSED) tracker.paused();
                if (status === PlayerStatus.PLAYING) tracker.played();
            },
            onPlayerStop: () => tracker.stopped(),
            onPlayerVolume,
            onQueueCleared: () => tracker.queueCleared(),
            onUserFavorite: ({ favorite, id, itemType, serverId }) =>
                act(favorite ? 'favorite' : 'unfavorite', serverId, actionItem(itemType), id),
            onUserRating: ({ id, itemType, rating, serverId }) =>
                act('rating', serverId, actionItem(itemType), id, { value: rating ?? 0 }),
        },
        [act, checkpoint, onPlayerVolume, tracker],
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
