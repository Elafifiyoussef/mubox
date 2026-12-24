import type { SongReviewItem } from '/@/renderer/features/mubox/api/cleanup-api';

// Run: node --test --experimental-strip-types src/renderer/features/mubox/health/review-kinds.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as kinds from './review-kinds.ts';

const { changeCount, reviewEntries, visibleFields } = kinds;

const card = (id: number, fields: Record<string, string>): SongReviewItem =>
    ({
        data: {
            fields: Object.fromEntries(
                Object.entries(fields).map(([field, why]) => [
                    field,
                    {
                        current: null,
                        options: [{ score: 90, source: 'musicbrainz', value: 'x' }],
                        why,
                    },
                ]),
            ),
        },
        id,
        kind: 'song',
        song: { artist: null, title: null },
        video_id: `v${id}`,
    }) as unknown as SongReviewItem;

test('a card counts only the fields a person can see', () => {
    assert.deepEqual(visibleFields(card(1, { mb_albumid: 'score', title: 'score' })), ['title']);
});

test('a card with only ids is left out, unless its match is unsure', () => {
    const entries = reviewEntries([
        card(1, { mb_albumid: 'score' }),
        card(2, { genre: 'score' }),
        card(3, { mb_artistid: 'weak match' }),
        card(4, { mb_albumid: 'other edition' }),
    ]);
    assert.deepEqual(
        entries.map((e) => (e.type === 'item' ? e.item.id : null)),
        [2, 3, 4],
    );
});

test('a card that only moves to the right edition counts as one change', () => {
    assert.equal(changeCount(card(1, { mb_albumid: 'other edition' })), 1);
    assert.equal(changeCount(card(2, { genre: 'score', title: 'score' })), 2);
});
