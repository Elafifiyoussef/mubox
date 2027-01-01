// Run: pnpm test:listening
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as listening from './listening.ts';

const { createListeningTracker } = listening;

interface Entry {
    clicked?: boolean;
    durationSec: number;
    id: string;
    uid: string;
}

const song = (id: string, durationSec = 200, more: Partial<Entry> = {}): Entry => ({
    durationSec,
    id,
    uid: `${id}-${(uid += 1)}`,
    ...more,
});
let uid = 0;

/** Drives the tracker with the calls the real player makes, in the order it makes them. */
const setup = (
    options: {
        current?: () => Entry | null;
        resume?: { end_pos: number; id: string; song_id: string };
        tail?: number;
    } = {},
) => {
    const plays: any[] = [];
    const deferred: (() => void)[] = [];
    let clock = 1000;
    let ids = 0;
    let at = 0;
    const tracker = createListeningTracker({
        current: options.current ?? (() => null),
        defer: (settle: () => void) => deferred.push(settle),
        finished: (play: any) => plays.push(play),
        id: () => `p${(ids += 1)}`,
        now: () => clock,
        picked: (entry: Entry) => Boolean(entry.clicked),
        resume: () => options.resume ?? null,
        tail: () => options.tail ?? 0,
    });
    const settle = () => deferred.splice(0).forEach((run) => run());
    const set = (sec: number) => {
        if (sec === at) return;
        const prev = at;
        at = sec;
        tracker.progress(sec, prev);
    };
    const api = {
        at: () => at,
        /** The engine moves to the next entry by itself. */
        auto: (next: Entry) => {
            set(0);
            tracker.songChanged(next);
            settle();
        },
        /** The queue ends: its first song shows again (the same entry when it has one), stopped. */
        end: (first?: Entry) => {
            set(0);
            if (first) tracker.songChanged(first);
            tracker.seeked(0);
            tracker.stopped();
            settle();
        },
        /** Next pressed. */
        next: (next: Entry) => {
            set(0);
            tracker.songChanged(next);
            tracker.moved('next');
            settle();
        },
        pause: (sec: number) => {
            tracker.paused();
            clock += sec;
            tracker.played();
            settle();
        },
        /** A new queue, or a click on a queued song. */
        pick: (next: Entry) => {
            set(0);
            tracker.songChanged(next);
            tracker.moved('picked');
            settle();
        },
        /** Plays to this position in half second ticks, as the engines report it. */
        play: (to: number, tick = 0.5) => {
            while (at + 1e-9 < to) {
                clock += tick;
                set(Math.min(to, at + tick));
            }
        },
        plays,
        /** Previous after more than 10 seconds: only the seek is announced, the engine follows. */
        previousToStart: () => {
            tracker.seeked(0);
            settle();
            set(0);
        },
        repeatOne: () => {
            set(0);
            tracker.repeated();
            settle();
        },
        seek: (sec: number) => {
            set(sec);
            tracker.seeked(sec);
            settle();
        },
        set,
        settle,
        /** Stop pressed. */
        stop: () => {
            set(0);
            tracker.seeked(0);
            tracker.stopped();
            settle();
        },
        tracker,
    };
    return api;
};

const brief = (plays: any[]) =>
    plays.map((p) => `${p.song_id} ${p.start_reason}>${p.end_reason} ${p.listened}`);

test('a song played to its end is finished, and the next one came by itself', () => {
    const p = setup();
    p.pick(song('a', 200, { clicked: true }));
    p.play(199.5);
    p.auto(song('b'));
    p.play(20);
    p.next(song('c'));
    assert.deepEqual(brief(p.plays), ['a picked>finished 199.5', 'b auto>next 20']);
    assert.deepEqual(p.plays[0].ranges, [[0, 199.5]]);
    assert.equal(p.plays[0].duration, 200);
    assert.equal(p.plays[0].ended_at - p.plays[0].started_at, 199);
});

test('the first song of an album that was started was not picked itself', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(40);
    p.pick(song('b', 200, { clicked: true }));
    assert.deepEqual(brief(p.plays), ['a started>picked_other 40']);
});

test('the last song of a one-song queue is finished', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(199);
    p.end();
    p.play(30); // play pressed again
    p.stop();
    assert.deepEqual(brief(p.plays), ['a started>finished 199', 'a repeat>stopped 30']);
});

test('the end of a longer queue gives its first song no play', () => {
    const p = setup();
    const first = song('a');
    p.pick(first);
    p.play(199);
    p.auto(song('b'));
    p.play(199);
    p.end({ ...first });
    assert.deepEqual(brief(p.plays), ['a started>finished 199', 'b auto>finished 199']);
    p.play(15);
    p.next(song('b'));
    assert.equal(brief(p.plays)[2], 'a started>next 15');
});

test('mpv says stopped before the song ended: still finished', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(199.5);
    p.stop();
    p.auto(song('b'));
    p.play(10);
    p.next(song('c'));
    assert.deepEqual(brief(p.plays), ['a started>finished 199.5', 'b auto>next 10']);
});

test('Next on the last song of the queue is a next, not an error', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(20);
    p.end(song('z'));
    assert.deepEqual(brief(p.plays), ['a started>next 20']);
});

test('repeat one: each round is a play', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(200);
    p.repeatOne();
    p.play(200);
    p.repeatOne();
    p.play(5);
    p.next(song('b'));
    assert.deepEqual(brief(p.plays), [
        'a started>finished 200',
        'a repeat>finished 200',
        'a repeat>next 5',
    ]);
});

test('repeat all with one song: each round is a play', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(199.5);
    p.set(0); // the entry stays the same, so nothing is announced
    p.play(199.5);
    p.set(0);
    p.play(60);
    p.next(song('b'));
    assert.deepEqual(brief(p.plays), [
        'a started>finished 199.5',
        'a repeat>finished 199.5',
        'a repeat>next 60',
    ]);
});

test('a jump to the last seconds is not listening', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(3);
    p.seek(195);
    p.play(197);
    p.next(song('b'));
    assert.deepEqual(brief(p.plays), ['a started>next 5']);
    assert.deepEqual(p.plays[0].ranges, [
        [0, 3],
        [195, 197],
    ]);
    assert.equal(p.plays[0].end_pos, 197);
});

test('a 5 second jump is not listening either', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(20);
    p.seek(25);
    p.play(30);
    p.seek(26);
    p.play(28);
    p.next(song('b'));
    assert.deepEqual(brief(p.plays), ['a started>next 27']);
    assert.deepEqual(p.plays[0].ranges, [
        [0, 20],
        [25, 30],
        [26, 28],
    ]);
});

test('back to the start after 150 seconds keeps those 150 seconds', () => {
    for (const back of ['seek', 'previous']) {
        const p = setup();
        p.pick(song('a'));
        p.play(150);
        if (back === 'seek') p.seek(0);
        else p.previousToStart();
        p.play(5);
        p.next(song('b'));
        assert.deepEqual(brief(p.plays), ['a started>restart 150', 'a restart>next 5'], back);
    }
});

test('back to the start in the first seconds stays one play', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(6);
    p.seek(0);
    p.play(30);
    p.next(song('b'));
    assert.deepEqual(brief(p.plays), ['a started>next 36']);
});

test('late ticks of the song before do not make a play', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(100);
    p.next(song('b'));
    p.set(100.5);
    p.set(101);
    p.set(0.2);
    p.play(40);
    p.next(song('c'));
    assert.equal(p.plays.length, 2);
    assert.equal(p.plays[1].start_reason, 'next');
    assert.ok(Math.abs(p.plays[1].listened - 40) < 1.1);
});

test('a song that starts a few seconds in was not heard before that', () => {
    const p = setup();
    p.pick(song('a'));
    p.set(3.4);
    p.play(20.4);
    p.next(song('b'));
    assert.deepEqual(brief(p.plays), ['a started>next 17']);
    assert.equal(p.plays[0].start_pos, 3.4);
});

test('stop, clear and Previous give their reason', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(50);
    p.stop();
    p.play(8);
    p.set(0);
    p.tracker.songChanged(song('z'));
    p.tracker.moved('previous');
    p.settle();
    p.play(12);
    p.set(0);
    p.tracker.songChanged(null);
    p.tracker.queueCleared();
    p.settle();
    assert.deepEqual(brief(p.plays), [
        'a started>stopped 50',
        'a repeat>previous 8',
        'z previous>queue_cleared 12',
    ]);
});

test('crossfade hands over early and still counts as the end', () => {
    const p = setup({ tail: 12 });
    p.pick(song('a'));
    p.play(188);
    p.auto(song('b'));
    assert.deepEqual(brief(p.plays), ['a started>finished 188']);
});

test('a song that ends by itself long before its end is an error', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(40);
    p.auto(song('b'));
    assert.deepEqual(brief(p.plays), ['a started>error 40']);
});

test('a song that never sounded is not a play', () => {
    const p = setup();
    p.pick(song('a'));
    p.next(song('b'));
    p.play(0.5);
    p.next(song('c'));
    p.auto(song('d'));
    assert.deepEqual(p.plays, []);
});

test('a short song and one of unknown length', () => {
    const p = setup();
    p.pick(song('a', 20));
    p.play(19.8);
    p.auto(song('b', 0));
    p.play(90);
    p.auto(song('c'));
    assert.deepEqual(brief(p.plays), ['a started>finished 19.8', 'b auto>finished 90']);
    assert.equal(p.plays[1].duration, null);
});

test('a short pause is counted, a long one ends the play', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(60);
    p.pause(300);
    p.play(100);
    p.pause(3600);
    p.play(120);
    p.next(song('b'));
    assert.deepEqual(brief(p.plays), ['a started>paused_long 100', 'a resumed>next 20']);
    const [first, second] = p.plays;
    assert.equal(first.pauses, 1);
    assert.equal(first.paused, 300);
    assert.equal(second.continues, first.id);
    assert.equal(second.start_pos, 100);
    assert.ok(second.started_at - first.ended_at >= 3600);
});

test('a play left paused ends when it last sounded', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(60);
    const until = p.tracker.snapshot()!.play.ended_at;
    p.tracker.paused();
    p.pick(song('b'));
    assert.equal(p.plays[0].ended_at, until);
});

test('speed: a tick can be longer than its time', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(60, 1.5);
    p.next(song('b'));
    assert.deepEqual(brief(p.plays), ['a started>next 60']);
});

test('a player that reports every second or two (DLNA) is followed', () => {
    const p = setup();
    p.pick(song('a'));
    p.play(100, 2);
    p.next(song('b'));
    assert.deepEqual(brief(p.plays), ['a started>next 100']);
});

test('the song restored at app start goes on as the same listening', () => {
    const entry = song('a');
    const p = setup({
        current: () => entry,
        resume: { end_pos: 121, id: 'old', song_id: 'a' },
    });
    p.set(120); // the saved position is put back, nothing plays yet
    p.play(140);
    p.next(song('b'));
    p.play(30);
    p.next(song('a'));
    p.play(20);
    p.next(song('c'));
    assert.deepEqual(brief(p.plays), ['a resumed>next 20', 'b next>next 30', 'a next>next 20']);
    assert.equal(p.plays[0].continues, 'old');
    assert.equal(p.plays[0].start_pos, 120);
    assert.equal(p.plays[2].continues, null);
});

test('a position restored after the first ticks counts too', () => {
    const entry = song('a');
    const p = setup({ current: () => entry, resume: { end_pos: 121, id: 'old', song_id: 'a' } });
    p.play(0.5);
    p.seek(120);
    p.play(140);
    p.next(song('b'));
    assert.deepEqual(brief(p.plays), ['a resumed>next 20']);
    assert.equal(p.plays[0].continues, 'old');
});

test('a queue loaded at start and never played leaves nothing', () => {
    let asked = 0;
    const p = setup({
        current: () => {
            asked += 1;
            return song('a');
        },
    });
    p.set(120);
    p.tracker.songChanged(null);
    p.settle();
    assert.deepEqual(p.plays, []);
    assert.equal(asked, 1);
});

test('private mode during a song keeps what was heard before, and nothing after', () => {
    const entry = song('a');
    const p = setup({ current: () => entry });
    p.pick(entry);
    p.play(40);
    p.tracker.unlog();
    p.play(90);
    assert.deepEqual(brief(p.plays), ['a started>stopped 40']);
    p.tracker.watch();
    p.play(110);
    p.next(song('b'));
    assert.deepEqual(brief(p.plays).slice(1), ['a started>next 20']);
});

test('an entry that is not logged is asked for once', () => {
    let asked = 0;
    const p = setup({
        current: () => {
            asked += 1;
            return null;
        },
    });
    p.play(30);
    assert.equal(asked, 1);
    assert.deepEqual(p.plays, []);
});

test('the open play can be kept in case the app closes', () => {
    const p = setup();
    p.pick(song('a'));
    assert.equal(p.tracker.snapshot(), null);
    p.play(33);
    const kept = p.tracker.snapshot()!;
    assert.equal(kept.play.end_reason, 'app_closed');
    assert.equal(kept.play.listened, 33);
    p.play(40);
    assert.equal(kept.play.ranges[0][1], 33);
    assert.equal(p.tracker.snapshot()!.play.id, kept.play.id);
});
