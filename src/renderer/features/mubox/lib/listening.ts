export interface ListenedSong {
    artist?: null | string;
    durationSec: number;
    id: string;
    title?: null | string;
}

/**
 * What the listening log sends for one player: a "play" when a song starts, then a "complete" or a
 * "skip" (with where it stopped) when the next one starts. No imports on purpose: it is unit tested
 * with Node's built-in runner (see listening.test.ts).
 */
export interface ListeningEntry {
    artist?: null | string;
    duration: null | number;
    event: 'complete' | 'play' | 'skip';
    position: number;
    song_id: string;
    /** The song's name and artist, so the export reads as songs and not only as codes. */
    title?: null | string;
}

/** Listened this much of a song (or got this close to its end) counts as finished. */
const COMPLETE_SHARE = 0.9;
const COMPLETE_LEFT_SEC = 10;

interface Playing extends ListenedSong {
    positionSec: number;
}

/** `current`: the song the player has now, or null when it isn't logged. Asked when a song plays that
 * no change announced, like the one restored at app start. */
export const createListeningTracker = (
    send: (entry: ListeningEntry) => void,
    current?: () => ListenedSong | null,
) => {
    let playing: null | Playing = null;
    // the song now is not logged: not asked for again on each tick, only after the next change
    let unlogged = false;

    const start = (song: ListenedSong) => {
        playing = { ...song, positionSec: 0 };
        send({
            artist: song.artist ?? null,
            duration: song.durationSec || null,
            event: 'play',
            position: 0,
            song_id: song.id,
            title: song.title ?? null,
        });
    };

    const finish = () => {
        const last = playing;
        playing = null;
        if (!last) return;
        const left = last.durationSec - last.positionSec;
        const done =
            last.durationSec > 0 &&
            (last.positionSec / last.durationSec >= COMPLETE_SHARE || left <= COMPLETE_LEFT_SEC);
        send({
            artist: last.artist ?? null,
            duration: last.durationSec || null,
            event: done ? 'complete' : 'skip',
            position: Math.round(last.positionSec),
            song_id: last.id,
            title: last.title ?? null,
        });
    };

    return {
        /** The store puts the position back to 0 just before it changes the song, so a drop to 0 is
         * not taken as the position; a real seek to 0 comes through `seeked`. */
        progress: (timestampSec: number, prevSec: number) => {
            if (!playing && !unlogged && current && timestampSec > 0) {
                const song = current();
                if (song) start(song);
                else unlogged = true;
            }
            if (!playing || (timestampSec < 1 && prevSec >= 1)) return;
            playing.positionSec = timestampSec;
        },
        /** The same song again (repeat one): the first round is over. */
        repeated: () => {
            const last = playing;
            if (!last) return;
            last.positionSec = last.durationSec;
            finish();
            start(last);
        },
        seeked: (timestampSec: number) => {
            if (playing) playing.positionSec = timestampSec;
        },
        /** null: no song, or one that isn't logged (private mode, a podcast). */
        songChanged: (song: ListenedSong | null) => {
            // the same song started again before a second of it played: one play, not two
            if (song && playing?.id === song.id && playing.positionSec < 1) return;
            unlogged = !song;
            finish();
            if (song) start(song);
        },
    };
};
