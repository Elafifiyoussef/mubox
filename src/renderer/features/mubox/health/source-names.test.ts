// Run: node --test --experimental-strip-types src/renderer/features/mubox/health/source-names.test.ts
import i18n from 'i18next';
import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import { muboxEn } from '../i18n/en.ts';
// @ts-expect-error Node's test runner needs the explicit .ts extension; the app tsconfig does not allow it
import * as names from './source-names.ts';

const { entryLink, sourceKey } = names;

/** Every source name the backend can send: cards, History, Settings, runs, Check sources, artist pictures. */
const BACKEND_SOURCES = [
    'acoustid',
    'album',
    'coverart',
    'deezer',
    'discogs',
    'fpcalc',
    'itunes',
    'lastfm',
    'library',
    'musicbrainz',
    'netease',
    'qqmusic',
    'title',
    'touhoudb.com',
    'utaitedb.net',
    'vocadb',
    'vocadb.net',
    'wikidata',
    'wikimedia',
    'wikipedia',
    'you',
    'youtube',
    'youtube music',
    'ytmusic',
];

test('every source name the backend can send has a display name', () => {
    const shown = muboxEn.cleanup.sourceNames as Record<string, string>;
    const missing = BACKEND_SOURCES.filter((source) => !shown[sourceKey(source)]);
    assert.deepEqual(missing, []);
});

test('names with a dot or a space are found by i18next', async () => {
    await i18n.init({ lng: 'en', resources: { en: { translation: { mubox: muboxEn } } } });
    const label = (source: string) => i18n.t(`mubox.cleanup.sourceNames.${sourceKey(source)}`);
    assert.equal(label('utaitedb.net'), 'UtaiteDB');
    assert.equal(label('touhoudb.com'), 'TouhouDB');
    assert.equal(label('vocadb.net'), 'VocaDB');
    assert.equal(label('vocadb'), 'VocaDB, UtaiteDB and TouhouDB');
    assert.equal(label('youtube music'), 'YouTube Music');
    assert.equal(label('ytmusic'), 'YouTube Music');
    assert.equal(label('youtube'), 'YouTube');
});

test('entryLink: only an https address on the site the name comes from', () => {
    assert.equal(entryLink('vocadb.net', 'https://vocadb.net/S/123'), 'https://vocadb.net/S/123');
    assert.equal(entryLink('utaitedb.net', 'https://utaitedb.net/S/9'), 'https://utaitedb.net/S/9');
    assert.equal(entryLink('touhoudb.com', 'https://touhoudb.com/S/7'), 'https://touhoudb.com/S/7');
    assert.equal(entryLink('vocadb.net', 'https://utaitedb.net/S/9'), null);
    assert.equal(entryLink('vocadb.net', 'http://vocadb.net/S/1'), null);
    assert.equal(entryLink('vocadb.net', 'https://vocadb.net.example.com/S/1'), null);
    assert.equal(entryLink('vocadb.net', 'https://vocadb.net:8443/S/1'), null);
    assert.equal(entryLink('vocadb.net', 'https://user@vocadb.net/S/1'), null);
    assert.equal(entryLink('vocadb.net', 'javascript:alert(1)'), null);
    assert.equal(entryLink('youtube', 'https://www.youtube.com/watch?v=x'), null);
    assert.equal(entryLink('vocadb.net', null), null);
    assert.equal(entryLink(undefined, 'https://vocadb.net/S/1'), null);
});

test('nameCredit: the credit site a card takes a value from, linked only to its own entry', () => {
    const { nameCredit } = names;
    const identity = { source: 'utaitedb.net', url: 'https://utaitedb.net/S/9' };
    assert.deepEqual(nameCredit(['musicbrainz', 'utaitedb.net'], identity), {
        site: 'utaitedb.net',
        url: 'https://utaitedb.net/S/9',
    });
    assert.deepEqual(nameCredit(['vocadb.net'], identity), { site: 'vocadb.net', url: null });
    assert.deepEqual(nameCredit(['touhoudb.com'], null), { site: 'touhoudb.com', url: null });
    assert.equal(nameCredit(['musicbrainz', 'title'], identity), null);
    assert.equal(nameCredit([], identity), null);
});
