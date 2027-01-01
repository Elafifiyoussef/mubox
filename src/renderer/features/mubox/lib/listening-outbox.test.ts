// Run: pnpm test:listening
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as outbox from './listening-outbox.ts';

const { createListeningOutbox, GONE_AFTER_SEC, GROUP, MAX_WAITING } = outbox;

const ME = { server: 's1', user: 'u1' };

const memory = (limit = Infinity) => {
    const values = new Map<string, string>();
    return {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => {
            if (value.length > limit) throw new Error('QuotaExceededError');
            values.set(key, value);
        },
    };
};

const play = (id: string, account = ME) => ({
    ...account,
    data: { id },
    kind: 'play' as const,
    song: { song_id: 'x' },
});

const setup = (options: Record<string, unknown> = {}) => {
    const groups: string[][] = [];
    const logs: string[] = [];
    const state = { now: 1000, up: true };
    const box = createListeningOutbox({
        alone: true,
        log: (message: string) => logs.push(message),
        now: () => state.now,
        send: async (items: any[]) => {
            if (!state.up) throw new Error('unreachable');
            groups.push(items.map((item) => item.data.id));
            return items.map((item) => item.data.id);
        },
        storage: memory(),
        window: 'w1',
        ...options,
    });
    return { box, groups, logs, state };
};

test('a play waits while the backend is down and is sent once it is back', async () => {
    const { box, groups, state } = setup();
    state.up = false;
    box.add(play('a'));
    await assert.rejects(box.sync(ME));
    assert.equal(box.size(), 1);
    state.up = true;
    box.add(play('b'));
    await box.sync(ME);
    assert.deepEqual(groups, [['a', 'b']]);
    assert.equal(box.size(), 0);
});

test('the same play is kept once', () => {
    const { box } = setup();
    box.add(play('a'));
    box.add(play('a'));
    assert.equal(box.size(), 1);
});

test('many plays go in groups', async () => {
    const { box, groups } = setup();
    for (let i = 0; i < GROUP + 5; i += 1) box.add(play(`p${i}`));
    await box.sync(ME);
    assert.deepEqual(
        groups.map((group) => group.length),
        [GROUP, 5],
    );
});

test('another account or server keeps its own plays', async () => {
    const { box, groups } = setup();
    box.add(play('mine'));
    box.add(play('theirs', { server: 's1', user: 'u2' }));
    box.add(play('elsewhere', { server: 's2', user: 'u1' }));
    await box.sync(ME);
    assert.deepEqual(groups, [['mine']]);
    assert.equal(box.size(), 2);
});

test('a play added while a group is on its way is not lost', async () => {
    const late = { add: () => {} };
    const { box } = setup({
        send: async (items: any[]) => {
            late.add();
            late.add = () => {};
            return items.map((item) => item.data.id);
        },
    });
    const sent: number[] = [];
    late.add = () => {
        box.add(play('late'));
        sent.push(box.size());
    };
    box.add(play('a'));
    await box.sync(ME);
    assert.deepEqual(sent, [2]);
    assert.equal(box.size(), 0);
});

test('a backend that answers without taking anything does not loop', async () => {
    const { box } = setup({ send: async () => [] });
    box.add(play('a'));
    await box.sync(ME);
    assert.equal(box.size(), 1);
});

test('the app closed during a song: the play is found at the next start', () => {
    const storage = memory();
    setup({ storage, window: 'w1' }).box.setOpen(play('open'));
    const { box } = setup({ storage, window: 'w2' });
    assert.equal(box.collectLost(true)?.data.id, 'open');
    assert.equal(box.size(), 1);
    assert.equal(box.collectLost(true), null);
});

test('a finished play is no longer open', () => {
    const storage = memory();
    const { box } = setup({ storage });
    box.setOpen(play('a'));
    box.add(play('a'));
    assert.equal(setup({ storage, window: 'w2' }).box.collectLost(true), null);
    assert.equal(box.size(), 1);
});

test('two tabs: the open play of the other one is left alone while it lives', () => {
    const storage = memory();
    const one = setup({ alone: false, storage, window: 'w1' });
    const two = setup({ alone: false, storage, window: 'w2' });
    one.box.setOpen(play('one'));
    assert.equal(two.box.collectLost(true), null);
    assert.equal(two.box.size(), 0);
    two.state.now += GONE_AFTER_SEC + 1;
    // taken over, but not as this tab's own play
    assert.equal(two.box.collectLost(false), null);
    assert.equal(two.box.size(), 1);
});

test('a tab that was reloaded finds its own play', () => {
    const storage = memory();
    setup({ alone: false, storage, window: 'w1' }).box.setOpen(play('a'));
    const again = setup({ alone: false, storage, window: 'w1' });
    assert.equal(again.box.collectLost(false), null);
    assert.equal(again.box.collectLost(true)?.data.id, 'a');
});

test('the oldest plays go when too many wait or no room is left', () => {
    const { box, logs } = setup();
    for (let i = 0; i < MAX_WAITING + 3; i += 1) box.add(play(`p${i}`));
    assert.equal(box.size(), MAX_WAITING);
    assert.ok(logs.length > 0);

    const small = setup({ storage: memory(400) });
    for (let i = 0; i < 10; i += 1) small.box.add(play(`p${i}`));
    assert.ok(small.box.size() > 0 && small.box.size() < 10);
});

test('broken saved data starts empty', () => {
    const storage = memory();
    storage.setItem('store_mubox_listening', '{oops');
    storage.setItem('store_mubox_listening_open', '[]]');
    const { box } = setup({ storage });
    assert.equal(box.size(), 0);
    assert.equal(box.collectLost(true), null);
    box.add(play('a'));
    assert.equal(box.size(), 1);
});
