// Run: node --test --experimental-strip-types src/renderer/features/tours/startup-gate.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as gateModule from './startup-gate.ts';

const {
    createGate,
    offerReady,
    RELEASE_NOTES_TIMEOUT_MS,
    releaseNotesStart,
    runReleaseNotesStartup,
} = gateModule;

type Gate = ReturnType<typeof createGate>;

const isSettled = async (promise: Promise<unknown>) => {
    let settled = false;
    promise.then(() => {
        settled = true;
    });
    await new Promise((resolve) => setImmediate(resolve));
    return settled;
};

const setup = (options: {
    body?: null | string;
    busy?: boolean;
    cancelled?: boolean;
    fetchError?: Error;
    gate?: Gate;
    stored: null | string;
    tookMs?: number;
}) => {
    const calls = {
        fetched: [] as number[],
        onClosed: null as (() => void) | null,
        opened: 0,
        saved: 0,
    };
    let clock = 1000;
    const gate = options.gate ?? createGate();
    const run = () =>
        runReleaseNotesStartup({
            fetchNotes: async (timeout: number) => {
                calls.fetched.push(timeout);
                clock += options.tookMs ?? 300;
                if (options.fetchError) throw options.fetchError;
                return options.body === undefined ? '## What is new' : options.body;
            },
            gate,
            isCancelled: () => Boolean(options.cancelled),
            now: () => clock,
            open: (onClosed: () => void) => {
                calls.opened += 1;
                calls.onClosed = onClosed;
            },
            readStored: () => options.stored,
            saveVersion: () => {
                calls.saved += 1;
            },
            tourBusy: () => Boolean(options.busy),
            version: '1.2.1',
        });
    return { calls, gate, run };
};

test('which start: new install, version already seen, or an update', () => {
    assert.equal(releaseNotesStart(null, '1.2.1'), 'new-install');
    assert.equal(releaseNotesStart('"1.2.1"', '1.2.1'), 'seen');
    assert.equal(releaseNotesStart('"1.2.0"', '1.2.1'), 'fetch');
    assert.equal(releaseNotesStart('', '1.2.1'), 'fetch');
});

test('new install: saves the version, skips the notes, the offer may show', async () => {
    const { calls, gate, run } = setup({ stored: null });
    assert.equal(await run(), 'new-install');
    assert.equal(calls.saved, 1);
    assert.equal(calls.opened, 0);
    assert.deepEqual(calls.fetched, []);
    assert.equal(gate.isOpen(), true);
});

test('version already seen: no request, no notes, the offer may show', async () => {
    const { calls, gate, run } = setup({ stored: '"1.2.1"' });
    assert.equal(await run(), 'seen');
    assert.deepEqual(calls.fetched, []);
    assert.equal(calls.opened, 0);
    assert.equal(calls.saved, 0);
    assert.equal(gate.isOpen(), true);
});

test('update: the notes show first and the offer waits until they are closed', async () => {
    const { calls, gate, run } = setup({ stored: '"1.2.0"' });
    const waiting = offerReady(false, gate);
    assert.equal(await run(), 'shown');
    assert.equal(calls.opened, 1);
    assert.equal(gate.isOpen(), false);
    assert.equal(await isSettled(waiting), false);
    calls.onClosed?.();
    assert.equal(gate.isOpen(), true);
    assert.equal(await isSettled(waiting), true);
    // the startup flow never saves the version itself; Dismiss and the X do, in the modal
    assert.equal(calls.saved, 0);
});

test('the request is limited to about 5 seconds', async () => {
    const { calls, run } = setup({ stored: '"1.2.0"' });
    await run();
    assert.deepEqual(calls.fetched, [RELEASE_NOTES_TIMEOUT_MS]);
    assert.equal(RELEASE_NOTES_TIMEOUT_MS, 5000);
});

test('request failed, timed out or offline: no notes, version left unseen, offer may show', async () => {
    for (const message of ['Network Error', 'timeout of 5000ms exceeded', 'Request failed 404']) {
        const { calls, gate, run } = setup({ fetchError: new Error(message), stored: '"1.2.0"' });
        assert.equal(await run(), 'failed');
        assert.equal(calls.opened, 0);
        assert.equal(calls.saved, 0);
        assert.equal(gate.isOpen(), true);
    }
});

test('a reply that comes after the limit never opens the notes late', async () => {
    const { calls, gate, run } = setup({ stored: '"1.2.0"', tookMs: RELEASE_NOTES_TIMEOUT_MS + 1 });
    assert.equal(await run(), 'late');
    assert.equal(calls.opened, 0);
    assert.equal(calls.saved, 0);
    assert.equal(gate.isOpen(), true);
});

test('a reply just inside the limit still shows the notes', async () => {
    const { calls, run } = setup({ stored: '"1.2.0"', tookMs: RELEASE_NOTES_TIMEOUT_MS });
    assert.equal(await run(), 'shown');
    assert.equal(calls.opened, 1);
});

test('no notes in the release: nothing shows, the offer may show', async () => {
    for (const body of ['', '   ', null]) {
        const { calls, gate, run } = setup({ body, stored: '"1.2.0"' });
        assert.equal(await run(), 'empty');
        assert.equal(calls.opened, 0);
        assert.equal(gate.isOpen(), true);
    }
});

test('the offer or a tour already on screen: the notes are skipped for this launch', async () => {
    const { calls, gate, run } = setup({ busy: true, stored: '"1.2.0"' });
    assert.equal(await run(), 'late');
    assert.equal(calls.opened, 0);
    assert.equal(calls.saved, 0);
    assert.equal(gate.isOpen(), true);
});

test('the screen went away during the request: nothing opens and the offer is not blocked', async () => {
    const { calls, gate, run } = setup({ cancelled: true, stored: '"1.2.0"' });
    assert.equal(await run(), 'done');
    assert.equal(calls.opened, 0);
    assert.equal(gate.isOpen(), true);
});

test('a second run in the same launch does nothing once the gate is open', async () => {
    const gate = createGate();
    gate.open();
    const { calls, run } = setup({ gate, stored: '"1.2.0"' });
    assert.equal(await run(), 'done');
    assert.deepEqual(calls.fetched, []);
    assert.equal(calls.opened, 0);
});

test('Restart all tours does not wait for the release notes', async () => {
    const gate = createGate();
    assert.equal(await isSettled(offerReady(true, gate)), true);
    assert.equal(await isSettled(offerReady(false, gate)), false);
});

test('the gate opens once for every waiter, and opening again is harmless', async () => {
    const gate = createGate();
    const first = gate.wait();
    const second = offerReady(false, gate);
    gate.open();
    gate.open();
    assert.equal(await isSettled(first), true);
    assert.equal(await isSettled(second), true);
    assert.equal(await isSettled(gate.wait()), true);
});
