// Run: node --test --experimental-strip-types src/renderer/features/mubox/release-notes/changelog.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import { parseChangelog } from './changelog.ts';

const root = new URL('../../../../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

test('versions, groups and items are read, and comments are left out', () => {
    const [newest, first] = parseChangelog(
        '# Changelog\n\n<!--\n## 9.9.9 - example\n-->\n\n## 1.1.0 - 2026-01-02\n\n### Bug fixes\n\n- One\n- Two\r\n\n## 1.0.0 - 2026-01-01\n\nThe first one.\n',
    );
    assert.deepEqual(newest, {
        blocks: [
            { text: 'Bug fixes', type: 'heading' },
            { items: ['One', 'Two'], type: 'list' },
        ],
        date: '2026-01-02',
        version: '1.1.0',
    });
    assert.deepEqual(first.blocks, [{ text: 'The first one.', type: 'text' }]);
});

test('CHANGELOG.md has notes for the version in package.json', () => {
    const { version } = JSON.parse(read('package.json'));
    const entry = parseChangelog(read('CHANGELOG.md')).find((v) => v.version === version);
    assert.ok(entry?.blocks.length, `no "## ${version} - ..." section`);
});
