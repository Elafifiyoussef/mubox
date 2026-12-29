// Run: node --test --experimental-strip-types src/renderer/features/tours/tour-logic.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Tour, TourRun, TourStep } from './tour-types';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as logic from './tour-logic.ts';

const {
    advance,
    anchorSelector,
    defaultTourState,
    findTarget,
    isFirstStep,
    isLastStep,
    isOutdated,
    markDismissed,
    markFinished,
    markSkipped,
    markStarted,
    moveRun,
    recordStep,
    restartAll,
    setAutoOffer,
    shouldAutoStart,
    shouldOfferFirstLaunch,
    skipMissingStep,
    startRun,
    stepPosition,
    tourKeyAction,
    tourMenuEntries,
    waitForTarget,
} = logic;

const makeStep = (id: string, target = [`a-${id}`]): TourStep => ({
    bodyKey: `${id}.body`,
    id,
    placement: 'right',
    target,
    titleKey: `${id}.title`,
});

const firstLaunch: Tour = {
    id: 'nav',
    kind: 'first-launch',
    steps: ['one', 'two', 'three', 'four'].map((id) => makeStep(id)),
    titleKey: 'nav.title',
    version: 1,
};

const feature: Tour = {
    id: 'screen',
    kind: 'feature',
    screen: '/screen',
    steps: [makeStep('s1'), makeStep('s2')],
    titleKey: 'screen.title',
    version: 1,
};

const count = firstLaunch.steps.length;

const move = (run: TourRun, direction: -1 | 1): TourRun => {
    const next = moveRun(run, count, direction);
    assert.notEqual(next, 'finish');
    return next as TourRun;
};

test('steps go in order with Next and Back', () => {
    let run = startRun('nav');
    assert.equal(run.index, 0);
    run = move(run, 1);
    assert.equal(run.index, 1);
    run = move(run, 1);
    assert.equal(run.index, 2);
    run = move(run, -1);
    assert.equal(run.index, 1);
});

test('Back on the first step stays there, Next on the last step finishes', () => {
    const first = startRun('nav');
    assert.equal(moveRun(first, count, -1), first);
    const last = { ...first, index: count - 1 };
    assert.equal(moveRun(last, count, 1), 'finish');
    assert.equal(isFirstStep(first, count), true);
    assert.equal(isLastStep(first, count), false);
    assert.equal(isLastStep(last, count), true);
    assert.equal(isFirstStep(last, count), false);
});

test('Next through the whole tour saves it as finished at the last step', () => {
    let saved = markStarted(defaultTourState(), firstLaunch);
    let run: null | ReturnType<typeof startRun> = startRun('nav');
    let steps = 0;
    while (run) {
        const next = advance(saved, run, firstLaunch, 1);
        saved = next.saved;
        run = next.run;
        steps += 1;
        if (run) assert.equal(saved.progress.nav.lastStep, run.index);
    }
    assert.equal(steps, count);
    assert.deepEqual(saved.progress.nav, { lastStep: count - 1, status: 'finished', version: 1 });
});

test('Back through advance moves back and remembers the step', () => {
    const saved = markStarted(defaultTourState(), firstLaunch);
    const next = advance(saved, { ...startRun('nav'), index: 2 }, firstLaunch, -1);
    assert.equal(next.run?.index, 1);
    assert.equal(next.direction, -1);
    assert.equal(next.saved.progress.nav.lastStep, 1);
    assert.equal(next.saved.progress.nav.status, 'started');
});

test('Skip tour saves skipped with the step it was left on', () => {
    const saved = markSkipped(markStarted(defaultTourState(), firstLaunch), firstLaunch, 2);
    assert.deepEqual(saved.progress.nav, { lastStep: 2, status: 'skipped', version: 1 });
});

test('keyboard: Right and Enter next, Left back, Esc skip, other keys nothing', () => {
    assert.equal(tourKeyAction('ArrowRight'), 'next');
    assert.equal(tourKeyAction('Enter'), 'next');
    assert.equal(tourKeyAction('ArrowLeft'), 'back');
    assert.equal(tourKeyAction('Escape'), 'skip');
    for (const key of ['a', ' ', 'Tab', 'ArrowUp', 'ArrowDown', 'Backspace']) {
        assert.equal(tourKeyAction(key), null);
    }
});

test('targets: the first anchor on screen wins, in the listed order', () => {
    const step = makeStep('x', ['missing', 'second', 'third']);
    const onScreen = new Set([anchorSelector('second'), anchorSelector('third')]);
    const query = (selector: string) => (onScreen.has(selector) ? selector : null);
    assert.equal(findTarget(step, query), anchorSelector('second'));
    assert.equal(
        findTarget(step, () => null),
        null,
    );
    assert.equal(anchorSelector('nav-search'), '[data-tour="nav-search"]');
});

test('waits for a target that shows up a little later', async () => {
    let polls = 0;
    const slept: number[] = [];
    const element = await waitForTarget(makeStep('x'), () => (++polls >= 4 ? 'found' : null), {
        interval: 100,
        sleep: async (ms) => void slept.push(ms),
        timeout: 1500,
    });
    assert.equal(element, 'found');
    assert.equal(polls, 4);
    assert.deepEqual(slept, [100, 100, 100]);
});

test('gives up on a target that never shows up, after the wait', async () => {
    let polls = 0;
    const element = await waitForTarget(
        makeStep('x'),
        () => {
            polls += 1;
            return null;
        },
        { interval: 100, sleep: async () => {}, timeout: 500 },
    );
    assert.equal(element, null);
    assert.equal(polls, 6);
});

test('stops waiting when the step is left', async () => {
    let cancelled = false;
    let polls = 0;
    const element = await waitForTarget(
        makeStep('x'),
        () => {
            polls += 1;
            cancelled = true;
            return null;
        },
        { isCancelled: () => cancelled, sleep: async () => {} },
    );
    assert.equal(element, null);
    assert.equal(polls, 1);
});

test('a missing target is skipped going forward', () => {
    const run = { ...startRun('nav'), index: 1 };
    const next = skipMissingStep(run, count, 1);
    assert.notEqual(next, 'finish');
    if (next === 'finish') return;
    assert.equal(next.index, 2);
    assert.deepEqual(next.missing, [1]);
    // Back later jumps over it
    const back = moveRun(next, count, -1);
    assert.notEqual(back, 'finish');
    if (back !== 'finish') assert.equal(back.index, 0);
});

test('a missing target going back carries on back, or forward when nothing is before it', () => {
    const run = { ...startRun('nav'), index: 2 };
    const back = skipMissingStep(run, count, -1);
    assert.ok(back !== 'finish' && back.index === 1);
    const atStart = { ...startRun('nav'), index: 0 };
    const forward = skipMissingStep(atStart, count, -1);
    assert.ok(forward !== 'finish' && forward.index === 1);
});

test('missing last steps finish the tour, every target missing finishes it', () => {
    const last = { ...startRun('nav'), index: count - 1 };
    assert.equal(skipMissingStep(last, count, 1), 'finish');
    let run: 'finish' | ReturnType<typeof startRun> = startRun('nav');
    let rounds = 0;
    while (run !== 'finish') {
        run = skipMissingStep(run, count, 1);
        rounds += 1;
    }
    assert.equal(rounds, count);
    const saved = markStarted(defaultTourState(), firstLaunch);
    const done = advance(saved, last, firstLaunch, 1, true);
    assert.equal(done.run, null);
    assert.equal(done.saved.progress.nav.status, 'finished');
});

test('the step counter leaves out skipped steps', () => {
    const run = { index: 2, missing: [1], tourId: 'nav' };
    assert.deepEqual(stepPosition(run, count), { position: 2, total: 3 });
    assert.deepEqual(stepPosition(startRun('nav'), count), { position: 1, total: 4 });
    assert.deepEqual(stepPosition({ ...startRun('nav'), index: 3 }, count), {
        position: 4,
        total: 4,
    });
});

test('saved progress: started, each step, finished, with the tour version', () => {
    let saved = markStarted(defaultTourState(), firstLaunch);
    assert.deepEqual(saved.progress.nav, { lastStep: 0, status: 'started', version: 1 });
    saved = recordStep(saved, firstLaunch, 2);
    assert.deepEqual(saved.progress.nav, { lastStep: 2, status: 'started', version: 1 });
    saved = markFinished(saved, firstLaunch, 3);
    assert.deepEqual(saved.progress.nav, { lastStep: 3, status: 'finished', version: 1 });
    // other tours are left alone
    saved = markStarted(saved, feature);
    assert.equal(saved.progress.nav.status, 'finished');
    assert.equal(saved.progress.screen.status, 'started');
});

test('a tour whose version went up counts as new again', () => {
    const saved = markFinished(defaultTourState(), firstLaunch, 3);
    assert.equal(isOutdated(saved.progress.nav, firstLaunch), false);
    const changed = { ...firstLaunch, version: 2 };
    assert.equal(isOutdated(saved.progress.nav, changed), true);
    assert.equal(isOutdated(undefined, firstLaunch), true);
    assert.equal(shouldOfferFirstLaunch(saved, changed, false), true);
    assert.deepEqual(tourMenuEntries([changed], saved.progress), [
        { finished: false, id: 'nav', titleKey: 'nav.title' },
    ]);
});

test('first launch: the popup is offered once, before anything is saved', () => {
    const fresh = defaultTourState();
    assert.equal(fresh.autoOffer, true);
    assert.equal(shouldOfferFirstLaunch(fresh, firstLaunch, false), true);
});

test('first launch: Not now and Start both stop the popup coming back', () => {
    const notNow = markDismissed(defaultTourState(), firstLaunch);
    assert.equal(notNow.progress.nav.status, 'dismissed');
    assert.equal(shouldOfferFirstLaunch(notNow, firstLaunch, false), false);
    const started = markStarted(defaultTourState(), firstLaunch);
    assert.equal(shouldOfferFirstLaunch(started, firstLaunch, false), false);
    const skipped = markSkipped(started, firstLaunch, 1);
    assert.equal(shouldOfferFirstLaunch(skipped, firstLaunch, false), false);
});

test('first launch: no popup while a tour runs, and none for feature tours', () => {
    assert.equal(shouldOfferFirstLaunch(defaultTourState(), firstLaunch, true), false);
    assert.equal(shouldOfferFirstLaunch(defaultTourState(), feature, false), false);
});

test('the setting off: no popup and no feature tour starts by itself', () => {
    const off = setAutoOffer(defaultTourState(), false);
    assert.equal(off.autoOffer, false);
    assert.equal(shouldOfferFirstLaunch(off, firstLaunch, false), false);
    assert.equal(shouldAutoStart(off, feature, false), false);
    assert.equal(setAutoOffer(off, true).autoOffer, true);
});

test('feature tours start on the first visit only, never during another tour', () => {
    const fresh = defaultTourState();
    assert.equal(shouldAutoStart(fresh, feature, false), true);
    assert.equal(shouldAutoStart(fresh, feature, true), false);
    assert.equal(shouldAutoStart(fresh, firstLaunch, false), false);
    for (const saved of [
        markStarted(fresh, feature),
        markSkipped(fresh, feature, 0),
        markFinished(fresh, feature, 1),
    ]) {
        assert.equal(shouldAutoStart(saved, feature, false), false);
    }
    const changed = { ...feature, version: 2 };
    assert.equal(shouldAutoStart(markFinished(fresh, feature, 1), changed, false), true);
});

test('Help > Tours replays a finished tour from its first step', () => {
    const finished = markFinished(defaultTourState(), firstLaunch, 3);
    assert.deepEqual(tourMenuEntries([firstLaunch, feature], finished.progress), [
        { finished: true, id: 'nav', titleKey: 'nav.title' },
        { finished: false, id: 'screen', titleKey: 'screen.title' },
    ]);
    const replay = markStarted(finished, firstLaunch);
    assert.deepEqual(startRun('nav'), { index: 0, missing: [], tourId: 'nav' });
    assert.deepEqual(replay.progress.nav, { lastStep: 0, status: 'started', version: 1 });
});

test('Restart all forgets every tour and asks the popup again, even with the setting off', () => {
    let saved = markFinished(defaultTourState(), firstLaunch, 3);
    saved = markSkipped(saved, feature, 0);
    saved = setAutoOffer(saved, false);
    const restarted = restartAll(saved);
    assert.deepEqual(restarted.progress, {});
    assert.equal(restarted.offerRequested, true);
    assert.equal(restarted.autoOffer, false);
    assert.equal(shouldOfferFirstLaunch(restarted, firstLaunch, false), true);
    assert.equal(shouldOfferFirstLaunch(restarted, firstLaunch, true), false);
    // answering the popup clears the request
    assert.equal(markDismissed(restarted, firstLaunch).offerRequested, false);
    assert.equal(markStarted(restarted, firstLaunch).offerRequested, false);
    // a feature tour does not clear it
    assert.equal(markStarted(restarted, feature).offerRequested, true);
});

test('Restart all with the setting on lets feature tours start again', () => {
    const saved = restartAll(markFinished(defaultTourState(), feature, 1));
    assert.equal(shouldAutoStart(saved, feature, false), true);
});

test('a screen tour waits longer for its first step, because Help may still be opening the screen', () => {
    const steps = [
        { bodyKey: '', id: 'a', placement: 'top' as const, target: ['a'], titleKey: '' },
    ];
    const tour: Tour = { id: 't', kind: 'feature', screen: '/x', steps, titleKey: '', version: 1 };
    assert.equal(logic.targetWait(tour, 0), logic.SCREEN_WAIT_MS);
    assert.equal(logic.targetWait(tour, 1), logic.TARGET_WAIT_MS);
    assert.equal(logic.targetWait({ ...tour, screen: undefined }, 0), logic.TARGET_WAIT_MS);
});

test('the highlight stays inside the list its target scrolls in', () => {
    const box = { height: 290, left: 10, top: 340, width: 200 };
    const list = { height: 80, left: 0, top: 330, width: 500 };
    assert.deepEqual(logic.visiblePart(box, []), box);
    assert.deepEqual(logic.visiblePart(box, [list]), { ...box, height: 70 });
    assert.deepEqual(logic.visiblePart(box, [{ ...list, top: 900 }]), box);
});
