/**
 * What the listening log sends for one player: a "play" when a song starts, then a "complete" or a
 * "skip" (with where it stopped) when the next one starts. No imports on purpose: it is unit tested
 * with Node's built-in runner (see listening.test.ts).
 */
export interface ListeningEntry {
    duration: null | number;
    event: 'complete' | 'play' | 'skip';
    position: number;
    song_id: string;
}

/** Listened this much of a song (or got this close to its end) counts as finished. */
const COMPLETE_SHARE = 0.9;
const COMPLETE_LEFT_SEC = 10;

interface Playing {
    durationSec: number;
    id: string;
    positionSec: number;
}

export const createListeningTracker = (send: (entry: ListeningEntry) => void) => {
    let playing: null | Playing = null;

    const start = (id: string, durationSec: number) => {
        playing = { durationSec, id, positionSec: 0 };
        send({ duration: durationSec || null, event: 'play', position: 0, song_id: id });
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
            duration: last.durationSec || null,
            event: done ? 'complete' : 'skip',
            position: Math.round(last.positionSec),
            song_id: last.id,
        });
    };

    return {
        /** The store puts the position back to 0 just before it changes the song, so a drop to 0 is
         * not taken as the position; a real seek to 0 comes through `seeked`. */
        progress: (timestampSec: number, prevSec: number) => {
            if (!playing || (timestampSec < 1 && prevSec >= 1)) return;
            playing.positionSec = timestampSec;
        },
        /** The same song again (repeat one): the first round is over. */
        repeated: () => {
            const last = playing;
            if (!last) return;
            last.positionSec = last.durationSec;
            finish();
            start(last.id, last.durationSec);
        },
        seeked: (timestampSec: number) => {
            if (playing) playing.positionSec = timestampSec;
        },
        /** null: no song, or one that isn't logged (private mode, a podcast). */
        songChanged: (song: null | { durationSec: number; id: string }) => {
            // the same song started again before a second of it played: one play, not two
            if (song && playing?.id === song.id && playing.positionSec < 1) return;
            finish();
            if (song) start(song.id, song.durationSec);
        },
    };
};
