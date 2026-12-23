import { closeModal, openModal } from '@mantine/modals';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
    artistReleases,
    CardRelease,
    chooseRelease,
    SearchArtist,
    searchArtists,
    SearchRelease,
    searchReleases,
} from '/@/renderer/features/mubox/api/cleanup-api';
import { getMuboxErrorMessage } from '/@/renderer/features/mubox/api/client';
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
    [r.title, typeLabel(r.type, r.secondary), r.year, r.track ? trackLabel(r.track) : null]
        .filter(Boolean)
        .join(' · ');

const searchReleaseLabel = (r: SearchRelease) =>
    [
        r.title,
        r.artist,
        typeLabel(r.primary_type, r.secondary_types),
        r.date?.slice(0, 4),
        r.track_count ? `${r.track_count}` : null,
    ]
        .filter(Boolean)
        .join(' · ');

const SEARCH_MODAL = 'mubox-cleanup-release-search';

/** Find another artist or release for a song nothing fits, then put the song on it. */
const ReleaseSearch = ({ onUse }: { onUse: (releaseId: string) => void }) => {
    const { t } = useTranslation();
    const [artist, setArtist] = useState('');
    const [release, setRelease] = useState('');
    const [artists, setArtists] = useState<SearchArtist[]>([]);
    const [found, setFound] = useState<SearchRelease[]>([]);
    const [pick, setPick] = useState<null | string>(null);
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState<null | string>(null);

    const run = async (task: () => Promise<void>) => {
        setBusy(true);
        setNote(null);
        try {
            await task();
        } catch (error) {
            toast.error({ message: getMuboxErrorMessage(error) });
        } finally {
            setBusy(false);
        }
    };

    const findArtists = () =>
        run(async () => {
            const result = await searchArtists(artist);
            setArtists(result.items);
            if (!result.items.length) setNote(t('mubox.cleanup.release.nothingFound'));
        });

    const releasesOf = (artistId: null | string) =>
        artistId &&
        run(async () => {
            const result = await artistReleases(artistId);
            setFound(result.items);
            setPick(null);
            if (result.too_many) setNote(t('mubox.cleanup.release.tooMany'));
            else if (!result.items.length) setNote(t('mubox.cleanup.release.nothingFound'));
        });

    const findReleases = () =>
        run(async () => {
            const result = await searchReleases(release, artist);
            setFound(result.items);
            setPick(null);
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
                    disabled={busy || !artist.trim()}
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
                    label={t('mubox.cleanup.release.artistReleases')}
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
                    disabled={busy || !release.trim()}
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
                    data={found.map((r) => ({ label: searchReleaseLabel(r), value: r.id }))}
                    label={t('mubox.cleanup.release.label')}
                    onChange={setPick}
                    searchable
                    value={pick}
                />
            )}
            <Group gap="sm" justify="flex-end">
                <Button onClick={() => closeModal(SEARCH_MODAL)} variant="default">
                    {t('mubox.cleanup.release.cancel')}
                </Button>
                <Button
                    disabled={busy || !pick}
                    onClick={() => {
                        if (!pick) return;
                        closeModal(SEARCH_MODAL);
                        onUse(pick);
                    }}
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
    id,
    onChoose,
    releases,
    suggested,
}: {
    id: number;
    onChoose: (task: () => Promise<unknown>) => void;
    releases: CardRelease[];
    /** The release the card's own suggestions come from. */
    suggested?: null | string;
}) => {
    const { t } = useTranslation();
    const [pick, setPick] = useState<null | string>(null);
    const use = (releaseId: string) =>
        onChoose(async () => {
            const result = await chooseRelease(id, releaseId);
            toast.success({
                message: t('mubox.cleanup.release.used', {
                    release: result.release,
                    track: result.track ?? '-',
                }),
            });
            return result;
        });

    const search = () =>
        openModal({
            children: <ReleaseSearch onUse={use} />,
            modalId: SEARCH_MODAL,
            size: 'lg',
            title: t('mubox.cleanup.release.searchTitle'),
        });

    const label = (r: CardRelease) => {
        const name = cardReleaseLabel(r, (n) => t('mubox.cleanup.release.track', { track: n }));
        return r.id === suggested ? `${name} (${t('mubox.cleanup.release.suggested')})` : name;
    };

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
                                data={releases.map((r) => ({ label: label(r), value: r.id }))}
                                label={t('mubox.cleanup.release.label')}
                                onChange={setPick}
                                placeholder={t('mubox.cleanup.release.placeholder')}
                                style={{ flex: 1 }}
                                value={pick}
                            />
                            <Button
                                disabled={!pick}
                                onClick={() => pick && use(pick)}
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
