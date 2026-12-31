// Run: node --test --experimental-strip-types src/renderer/features/tours/tours.test.ts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import type { Tour } from './tour-types';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import { muboxEn } from '../mubox/i18n/en.ts';

const here = dirname(fileURLToPath(import.meta.url));
const rendererRoot = join(here, '..', '..');
const toursDir = join(here, 'tours');

const tourFiles = readdirSync(toursDir).filter((file) => file.endsWith('.tour.ts'));

const loadTours = async () => {
    const loaded: { exportName: string; file: string; tour: Tour }[] = [];
    for (const file of tourFiles) {
        const module = await import(pathToFileURL(join(toursDir, file)).href);
        for (const [exportName, value] of Object.entries(module)) {
            loaded.push({ exportName, file, tour: value as Tour });
        }
    }
    return loaded;
};

const sourceFiles = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return sourceFiles(path);
        return /\.tsx?$/.test(name) && !name.endsWith('.test.ts') ? [path] : [];
    });

const appSource = sourceFiles(rendererRoot)
    .filter((path) => !path.startsWith(join(here, 'tours')))
    .map((path) => readFileSync(path, 'utf8'));

const attributeValues = (attribute: string) => {
    const values = new Set<string>();
    const pattern = new RegExp(`${attribute}=(?:"([^"]+)"|\\{([^}]*)\\})`, 'g');
    for (const source of appSource) {
        for (const match of source.matchAll(pattern)) {
            if (match[1]) values.add(match[1]);
            for (const quoted of (match[2] ?? '').matchAll(/'([^']+)'/g)) values.add(quoted[1]);
        }
    }
    return values;
};

const translate = (key: string) => {
    assert.ok(key.startsWith('mubox.'), `${key} should be a mubox.* key`);
    let node: unknown = muboxEn;
    for (const part of key.slice('mubox.'.length).split('.')) {
        node = (node as Record<string, unknown> | undefined)?.[part];
    }
    return node;
};

const assertText = (key: string) => {
    const value = translate(key);
    assert.equal(typeof value, 'string', `missing English text for ${key}`);
    assert.ok((value as string).length > 0, `empty English text for ${key}`);
    assert.ok(!(value as string).includes('\u2014'), `${key} uses an em dash`);
};

test('every tour file is in the registry and every tour id is unique', async () => {
    const registry = readFileSync(join(here, 'tour-registry.ts'), 'utf8');
    const loaded = await loadTours();
    assert.ok(loaded.length > 0);
    for (const { exportName, file } of loaded) {
        assert.match(registry, new RegExp(`\\b${exportName}\\b`), `${file} is not registered`);
    }
    const ids = loaded.map(({ tour }) => tour.id);
    assert.equal(new Set(ids).size, ids.length);
});

test('tours are well formed: version, steps, placements, unique step ids', async () => {
    for (const { tour } of await loadTours()) {
        assert.ok(Number.isInteger(tour.version) && tour.version >= 1, tour.id);
        assert.ok(tour.steps.length > 0 && tour.steps.length <= 9, `${tour.id} has 1 to 9 steps`);
        assert.equal(new Set(tour.steps.map((s) => s.id)).size, tour.steps.length);
        for (const step of tour.steps) {
            assert.ok(['bottom', 'left', 'right', 'top'].includes(step.placement));
            assert.ok(step.target.length > 0, `${tour.id}/${step.id} has a target`);
        }
        if (tour.kind === 'feature') assert.ok(tour.screen, `${tour.id} names its screen`);
    }
});

test('every feature tour starts on its own screen, which is a mubox page', async () => {
    const constants = readFileSync(join(rendererRoot, 'features', 'mubox', 'constants.ts'), 'utf8');
    for (const { tour } of await loadTours()) {
        if (tour.kind !== 'feature') continue;
        assert.ok(constants.includes(`'${tour.screen}'`), `${tour.screen} is no mubox page`);
        const starts = appSource.filter((source) => source.includes(`useFeatureTour('${tour.id}'`));
        assert.equal(starts.length, 1, `one screen starts ${tour.id}`);
    }
});

test('the 2.0 screens have a tour each', async () => {
    const ids = (await loadTours()).map(({ tour }) => tour.id);
    assert.deepEqual(ids.sort(), ['downloader', 'health', 'navigation']);
});

test('the tabs Library Health opens for its tour belong to steps of that tour', async () => {
    const health = (await loadTours()).find(({ tour }) => tour.id === 'health')!.tour;
    const page = readFileSync(
        join(rendererRoot, 'features', 'mubox', 'health', 'health-page.tsx'),
        'utf8',
    );
    const map = page.match(/const TOUR_SECTIONS[^{]*\{([^}]*)\}/)?.[1] ?? '';
    const steps = [...map.matchAll(/(\w+): '/g)].map((match) => match[1]);
    assert.ok(steps.length > 0);
    for (const id of steps)
        assert.ok(
            health.steps.some((step) => step.id === id),
            id,
        );
});

test('there is exactly one first-launch tour', async () => {
    const firstLaunch = (await loadTours()).filter(({ tour }) => tour.kind === 'first-launch');
    assert.equal(firstLaunch.length, 1);
});

test('every anchor a tour points at exists in the app', async () => {
    const anchors = attributeValues('data-tour');
    for (const { tour } of await loadTours()) {
        for (const step of tour.steps) {
            for (const anchor of step.target) {
                assert.ok(anchors.has(anchor), `no data-tour="${anchor}" in the app`);
            }
        }
    }
});

test('every tour text has English copy', async () => {
    for (const { tour } of await loadTours()) {
        assertText(tour.titleKey);
        for (const step of tour.steps) {
            assertText(step.titleKey);
            assertText(step.bodyKey);
            if (step.nextKey) assertText(step.nextKey);
        }
    }
});

test('every mubox.tours.* key used by the tour screens has English copy', () => {
    const dir = join(here, 'components');
    const keys = new Set<string>();
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.tsx'))) {
        const source = readFileSync(join(dir, file), 'utf8');
        for (const match of source.matchAll(/'(mubox\.tours\.[\w.]+)'/g)) keys.add(match[1]);
    }
    for (const key of ['back', 'next', 'done', 'skip', 'counter', 'offer.start', 'offer.notNow']) {
        assert.ok(keys.has(`mubox.tours.${key}`), `the screens use mubox.tours.${key}`);
    }
    for (const key of keys) assertText(key);
});

test('the navigation tour covers getting around only, not how screens work', async () => {
    const nav = (await loadTours()).find(({ tour }) => tour.id === 'navigation')?.tour;
    assert.ok(nav);
    assert.equal(nav.kind, 'first-launch');
    for (const step of nav.steps) {
        for (const anchor of step.target) assert.match(anchor, /^nav-/);
    }
    const anchors = nav.steps.flatMap((step) => step.target);
    for (const area of [
        'nav-sidebar',
        'nav-mubox',
        'nav-search',
        'nav-player-bar',
        'nav-app-menu',
    ]) {
        assert.ok(anchors.includes(area), `the navigation tour shows ${area}`);
    }
});

test('the app mounts the tours, the Help menu and the setting', () => {
    const read = (path: string) => readFileSync(join(rendererRoot, path), 'utf8');
    assert.match(read('layouts/default-layout.tsx'), /<TourRoot \/>/);
    assert.match(read('features/context-menu/menus/app-context-menu.tsx'), /<TourHelpMenu \/>/);
    assert.match(
        read('features/settings/components/general/general-tab.tsx'),
        /component: TourSettings/,
    );
    assert.match(read('features/tours/hooks/use-feature-tour.ts'), /export const useFeatureTour/);
});

test('the release notes close only themselves and gate the tour offer', () => {
    const notes = readFileSync(join(rendererRoot, 'release-notes-modal.tsx'), 'utf8');
    assert.doesNotMatch(notes, /closeAllModals/);
    assert.match(notes, /closeModal\(RELEASE_NOTES_MODAL_ID\)/);
    assert.equal(notes.match(/modalId: RELEASE_NOTES_MODAL_ID/g)?.length, 2);
    assert.match(notes, /runReleaseNotesStartup\(/);
    const root = readFileSync(join(here, 'components', 'tour-root.tsx'), 'utf8');
    assert.match(root, /offerReady\(offerRequested, releaseNotesGate\)/);
});

const appEn = JSON.parse(
    readFileSync(join(rendererRoot, '..', 'i18n', 'locales', 'en.json'), 'utf8'),
);

const plain = (text: string) => text.replace(/<\/?[bci]>/g, '');

test('a step text uses only the tags the bubble draws, each one closed', async () => {
    for (const { tour } of await loadTours()) {
        for (const step of tour.steps) {
            const text = translate(step.bodyKey) as string;
            const rest = text.replace(/<([bci])>[^<]*<\/\1>/g, '');
            assert.doesNotMatch(rest, /<\/?\w/, `${tour.id}.${step.id}`);
        }
    }
});

test('step 1 names the sidebar setting as the app does, on its own line', async () => {
    const nav = (await loadTours()).find(({ tour }) => tour.id === 'navigation')!.tour;
    const body = plain(translate(nav.steps[0].bodyKey) as string);
    const [first, second] = body.split(/\n+/);
    assert.match(first, /Pick one to open it\.$/);
    assert.equal(
        second,
        `You can hide or reorder these in Settings > ${appEn.page.setting.generalTab} > ${appEn.setting.sidebarConfiguration}.`,
    );
    const player = readFileSync(join(here, 'components', 'tour-player.module.css'), 'utf8');
    assert.match(player, /white-space: pre-line/);
});

test('step 2 outlines the whole Library tools group, or the collapsed sidebar', async () => {
    const nav = (await loadTours()).find(({ tour }) => tour.id === 'navigation')!.tour;
    const downloader = nav.steps.find((step) => step.id === 'downloader')!;
    assert.deepEqual(downloader.target, ['nav-mubox', 'nav-sidebar']);
    assert.ok(!attributeValues('data-tour').has('nav-downloader'));
});

test('no step shows an example box any more', async () => {
    for (const { tour } of await loadTours()) {
        for (const step of tour.steps) assert.equal('sample' in step, false, step.id);
    }
    assert.equal(attributeValues('data-tour-filled').size, 0);
    assert.equal((muboxEn.tours as Record<string, unknown>).sample, undefined);
    assert.equal(
        plain(translate('mubox.tours.navigation.steps.playlists.body') as string),
        'Your playlists live here.\n\nYou can add a new one with the + button.',
    );
});
