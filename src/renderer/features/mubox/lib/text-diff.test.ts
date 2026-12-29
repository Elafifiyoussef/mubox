// Run: node --test --experimental-strip-types src/renderer/features/mubox/lib/text-diff.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as textDiff from './text-diff.ts';

const { diffText } = textDiff;

/** The parts in one line: kept text as it is, [-removed-] and {+added+}. */
const marked = (before: string, after: string) =>
    diffText(before, after)
        .map(({ kind, text }) =>
            kind === 'kept' ? text : kind === 'removed' ? `[-${text}-]` : `{+${text}+}`,
        )
        .join('');

test('marks both ends when a title is cut on both sides', () => {
    assert.equal(
        marked(
            '【Hatsune Miku】- Sky Burial (CD-R Version) 【Utsu-P】',
            'Sky Burial (CD-R Version)',
        ),
        '[-【Hatsune Miku】- -]Sky Burial (CD-R Version)[- 【Utsu-P】-]',
    );
    assert.equal(marked('category', 'cat'), '[-category-]{+cat+}');
});

test('marks only the part that goes', () => {
    assert.equal(marked('鬱P / Utsu-P', '鬱P'), '鬱P[- / Utsu-P-]');
    assert.equal(marked('鬱P / Utsu-P', 'Utsu-P'), '[-鬱P / -]Utsu-P');
    assert.equal(
        marked('夢 -Bonus Track- (feat. MAYU)', '夢 (feat. MAYU)'),
        '夢 [--Bonus Track- -](feat. MAYU)',
    );
});

test('nothing before or after is all added or all removed', () => {
    assert.equal(marked('', 'Metal'), '{+Metal+}');
    assert.equal(marked('Metal', ''), '[-Metal-]');
    assert.equal(marked('Metal', 'Metal'), 'Metal');
});

test('texts with little in common are shown whole', () => {
    assert.equal(
        marked('HALLUCINATION', 'ハルシネイション'),
        '[-HALLUCINATION-]{+ハルシネイション+}',
    );
});

test('dates and numbers are shown whole', () => {
    assert.equal(marked('2024-07-02', '2024-07-03'), '[-2024-07-02-]{+2024-07-03+}');
    assert.equal(marked('1', '14'), '[-1-]{+14+}');
});

test('words are not cut in the middle', () => {
    assert.equal(
        marked('Fall Collection of songs', 'Full Collection of songs'),
        '[-Fall-]{+Full+} Collection of songs',
    );
    assert.equal(marked('My long song', 'My long songs'), 'My long [-song-]{+songs+}');
});

test('Japanese is split where it changes, and the parts add up to both texts', () => {
    assert.equal(
        marked('中村さんそをＲemix', '中村さんそをRemix'),
        '中村さんそを[-Ｒemix-]{+Remix+}',
    );
    for (const [before, after] of [
        ['aaa', 'aaaa'],
        ['夢夢', '夢夢夢'],
        ['a b a', 'a'],
        ['😀 x', '😀 y'],
    ]) {
        const join = (skip: string) =>
            diffText(before, after)
                .filter(({ kind }) => kind !== skip)
                .map(({ text }) => text)
                .join('');
        assert.equal(join('added'), before);
        assert.equal(join('removed'), after);
    }
});

test('a text found inside a word is not taken as cut from it', () => {
    assert.equal(marked('Hello World', 'lo World'), '[-Hello-]{+lo+} World');
    assert.equal(marked('lo World', 'Hello World'), '[-lo-]{+Hello+} World');
});
