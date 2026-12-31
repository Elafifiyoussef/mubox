import { closeModal, openModal } from '@mantine/modals';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
    artistReleases,
    CardRelease,
    chooseRelease,
    ReleaseTrack,
    SearchArtist,
    searchArtists,
    SearchRelease,
    searchReleases,
} from '/@/renderer/features/mubox/api/cleanup-api';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
import { namesLine } from '/@/renderer/features/mubox/health/format';
import { formatLength } from '/@/renderer/features/mubox/health/lists';
import { Accordion } from '/@/shared/components/accordion/accordion';
import { Button } from '/@/shared/components/button/button';
import { Group } from '/@/shared/components/group/group';
import { Icon } from '/@/shared/components/icon/icon';
import { Select } from '/@/shared/components/select/select';
import { Stack } from '/@/shared/components/stack/stack';
import { TextInput } from '/@/shared/components/text-input/text-input';
import { Text } from '/@/shared/components/text/text';
import { toast } from '/@/shared/components/toast/toast';

/** The album fields a release choice changes together; the card hides them while it is written. */
export const RELEASE_FIELDS = [
    'album',
    'albumartist',
    'albumartist_sort',
    'album_source',
    'comp',
    'cover',
    'date',
    'disc',
    'mb_albumartistid',
    'mb_albumid',
    'mb_releasegroupid',
    'releasedate',
    'track',
];

const typeLabel = (type: null | string, secondary: string[] = []) =>
    [type, ...secondary].filter(Boolean).join(' + ');

const cardReleaseLabel = (r: CardRelease, trackLabel: (n: number) => string) =>
    namesLine([
        r.title,
        typeLabel(r.type, r.secondary),
        r.year,
        r.track ? trackLabel(r.track) : null,
    ]);

/**
 * The card's releases with a line each that tells them apart: the track count is added where two lines
 * would read the same, and releases that still read the same are listed once.
 */
const distinctReleases = (
    releases: CardRelease[],
    label: (r: CardRelease) => string,
    count: (n: number) => string,
) => {
    const lines = releases.map((r) => ({ label: label(r), release: r }));
    const twice = (text: string) => lines.filter((l) => l.label === text).length > 1;
    const told = lines.map((l) =>
        twice(l.label) && l.release.track_count
            ? { ...l, label: `${l.label} · ${count(l.release.track_count)}` }
            : l,
    );
    return told.filter((l, i) => told.findIndex((o) => o.label === l.label) === i);
};

const trackLabel = (t: ReleaseTrack) =>
    `${t.track ?? '-'}. ${t.title ?? ''}${t.length ? ` (${formatLength(t.length)})` : ''}`;

type UseRelease = (releaseId: string, recording?: string) => Promise<null | ReleaseTrack[]>;

const searchReleaseLabel = (r: SearchRelease) =>
    namesLine([
        r.title,
        r.artist,
        typeLabel(r.primary_type, r.secondary_types),
        r.date?.slice(0, 4),
        r.track_count ? `${r.track_count}` : null,
    ]);

/** Found releases with a line each that tells them apart: the full date where the year doesn't, else once. */
const distinctFound = (found: SearchRelease[]) => {
    const lines = found.map((r) => ({ label: searchReleaseLabel(r), release: r }));
    const told = lines.map((l) =>
        lines.filter((o) => o.label === l.label).length > 1 && l.release.date
            ? { ...l, label: `${l.label} · ${l.release.date}` }
            : l,
    );
    return told
        .filter((l, i) => told.findIndex((o) => o.label === l.label) === i)
        .map((l) => ({ label: l.label, value: l.release.id }));
};

const SEARCH_MODAL = 'mubox-cleanup-release-search';

/** Find another artist or release for a song nothing fits, then put the song on it. */
const ReleaseSearch = ({
    artist: songArtist,
    onUse,
}: {
    artist?: null | string;
    onUse: UseRelease;
}) => {
    const { t } = useTranslation();
    const [artist, setArtist] = useState(songArtist ?? '');
    const [release, setRelease] = useState('');
    const [artists, setArtists] = useState<SearchArtist[]>([]);
    const [found, setFound] = useState<SearchRelease[]>([]);
    const [pick, setPick] = useState<null | string>(null);
    const [tracks, setTracks] = useState<null | ReleaseTrack[]>(null);
    const [track, setTrack] = useState<null | string>(null);
    const [busy, setBusy] = useState<'artist' | 'release' | 'use' | null>(null);
    const [note, setNote] = useState<null | string>(null);

    const run = async (what: 'artist' | 'release' | 'use', task: () => Promise<void>) => {
        setBusy(what);
        setNote(null);
        try {
            await task();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(null);
        }
    };

    const choose = (releaseId: null | string) => {
        setPick(releaseId);
        setTracks(null);
        setTrack(null);
    };

    // the window stays open until the song is on the release, so nothing typed is lost when it is refused
    const use = () =>
        pick &&
        run('use', async () => {
            const offered = await onUse(pick, track ?? undefined);
            if (offered) setTracks(offered);
            else closeModal(SEARCH_MODAL);
        });

    const findArtists = () =>
        run('artist', async () => {
            const result = await searchArtists(artist);
            setArtists(result.items);
            if (!result.items.length) setNote(t('mubox.cleanup.release.nothingFound'));
        });

    const releasesOf = (artistId: null | string) =>
        artistId &&
        run('artist', async () => {
            const result = await artistReleases(artistId);
            setFound(result.items);
            choose(null);
            if (result.too_many) setNote(t('mubox.cleanup.release.tooMany'));
            else if (!result.items.length) setNote(t('mubox.cleanup.release.nothingFound'));
        });

    const findReleases = () =>
        run('release', async () => {
            const result = await searchReleases(release, artist);
            setFound(result.items);
            choose(null);
            if (!result.items.length) setNote(t('mubox.cleanup.release.nothingFound'));
        });

    return (
        <Stack gap="md">
            <Group align="flex-end" gap="sm" wrap="nowrap">
                <TextInput
                    label={t('mubox.cleanup.release.artist')}
                    onChange={(event) => setArtist(event.currentTarget.value)}
                    style={{ flex: 1 }}
                    value={artist}
                />
                <Button
                    aria-label={t('mubox.cleanup.release.findArtist')}
                    disabled={!!busy || !artist.trim()}
                    loading={busy === 'artist'}
                    onClick={findArtists}
                    variant="default"
                >
                    {t('mubox.cleanup.release.find')}
                </Button>
            </Group>
            {artists.length > 0 && (
                <Select
                    data={artists.map((a) => ({
                        label: [a.name, a.type, a.country].filter(Boolean).join(' · '),
                        value: a.id,
                    }))}
                    label={t('mubox.cleanup.release.artist')}
                    onChange={releasesOf}
                />
            )}
            <Group align="flex-end" gap="sm" wrap="nowrap">
                <TextInput
                    label={t('mubox.cleanup.release.release')}
                    onChange={(event) => setRelease(event.currentTarget.value)}
                    style={{ flex: 1 }}
                    value={release}
                />
                <Button
                    aria-label={t('mubox.cleanup.release.findRelease')}
                    disabled={!!busy || !release.trim()}
                    loading={busy === 'release'}
                    onClick={findReleases}
                    variant="default"
                >
                    {t('mubox.cleanup.release.find')}
                </Button>
            </Group>
            {note && (
                <Text isMuted size="sm">
                    {note}
                </Text>
            )}
            {found.length > 0 && (
                <Select
                    data={distinctFound(found)}
                    label={t('mubox.cleanup.release.label')}
                    onChange={choose}
                    searchable
                    value={pick}
                />
            )}
            {tracks && (
                <Select
                    data={tracks.map((x) => ({ label: trackLabel(x), value: x.recording }))}
                    label={t('mubox.cleanup.release.trackPick')}
                    onChange={setTrack}
                    value={track}
                />
            )}
            <Group gap="sm" justify="flex-end">
                <Button onClick={() => closeModal(SEARCH_MODAL)} variant="default">
                    {t('mubox.cleanup.release.cancel')}
                </Button>
                <Button
                    disabled={(!!busy && busy !== 'use') || !pick || (!!tracks && !track)}
                    loading={busy === 'use'}
                    onClick={use}
                    variant="filled"
                >
                    {t('mubox.cleanup.release.use')}
                </Button>
            </Group>
        </Stack>
    );
};

/**
 * On a song's panel, folded: for a song on the wrong album. Every release that has the song, to put it on
 * another one (album, track, date, cover and ids change together, at once), and a search when none fits.
 * Nothing is picked beforehand, because using one writes without Apply.
 */
export const ReleaseChoice = ({
    artist,
    id,
    onChoose,
    releases,
    suggested,
}: {
    /** The song's artist, to start the search from. */
    artist?: null | string;
    id: number;
    onChoose: (task: () => Promise<unknown>) => void;
    releases: CardRelease[];
    /** The release the card's own suggestions come from. */
    suggested?: null | string;
}) => {
    const { t } = useTranslation();
    const [pick, setPick] = useState<null | string>(null);
    const [using, setUsing] = useState(false);

    /** The release's tracks when none fits by itself (only the search asks for them); null once it is used. */
    const request = async (releaseId: string, recording?: string, pickTrack = false) => {
        const result = await chooseRelease(id, releaseId, { pick: pickTrack, recording });
        if (result.choose) return result.choose;
        toast.success({
            message: t('mubox.cleanup.release.used', {
                release: result.release,
                track: result.track ?? '-',
            }),
        });
        onChoose(() => Promise.resolve(result));
        return null;
    };

    const takeListed = async (releaseId: string) => {
        setUsing(true);
        try {
            await request(releaseId);
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setUsing(false);
        }
    };

    const search = () =>
        openModal({
            children: (
                <ReleaseSearch
                    artist={artist}
                    onUse={(releaseId, recording) => request(releaseId, recording, true)}
                />
            ),
            modalId: SEARCH_MODAL,
            size: 'lg',
            title: t('mubox.cleanup.release.searchTitle'),
        });

    const label = (r: CardRelease) =>
        cardReleaseLabel(r, (n) => t('mubox.cleanup.release.track', { track: n }));
    // the suggested release goes first, so it is the one kept when two read the same
    const listed = distinctReleases(
        [...releases].sort((a, b) => Number(b.id === suggested) - Number(a.id === suggested)),
        label,
        (n) => t('mubox.cleanup.release.trackCount', { count: n }),
    ).map((l) => ({
        label:
            l.release.id === suggested
                ? `${l.label} (${t('mubox.cleanup.release.suggested')})`
                : l.label,
        value: l.release.id,
    }));

    return (
        <Accordion.Item value="release">
            <Accordion.Control>{t('mubox.cleanup.release.wrong')}</Accordion.Control>
            <Accordion.Panel>
                <Stack gap="md">
                    <Text isMuted size="sm">
                        {t('mubox.cleanup.release.help')}
                    </Text>
                    {releases.some((r) => r.id !== suggested) && (
                        <Group align="flex-end" gap="sm" wrap="nowrap">
                            <Select
                                data={listed}
                                label={t('mubox.cleanup.release.label')}
                                onChange={setPick}
                                placeholder={t('mubox.cleanup.release.placeholder')}
                                style={{ flex: 1 }}
                                value={pick}
                            />
                            <Button
                                disabled={!pick}
                                loading={using}
                                onClick={() => pick && takeListed(pick)}
                                variant="default"
                            >
                                {t('mubox.cleanup.release.use')}
                            </Button>
                        </Group>
                    )}
                    <Group>
                        <Button
                            leftSection={<Icon icon="search" />}
                            onClick={search}
                            variant="default"
                        >
                            {t('mubox.cleanup.release.search')}
                        </Button>
                    </Group>
                </Stack>
            </Accordion.Panel>
        </Accordion.Item>
    );
};
