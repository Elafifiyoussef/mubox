import { closeModal, openModal } from '@mantine/modals';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import changelog from '../../CHANGELOG.md?raw';
import packageJson from '../../package.json';

import { parseChangelog } from '/@/renderer/features/mubox/release-notes/changelog';
import { isOfferOpen } from '/@/renderer/features/tours/components/first-launch-offer';
import { releaseNotesGate, runReleaseNotesStartup } from '/@/renderer/features/tours/startup-gate';
import { useTourStore } from '/@/renderer/features/tours/store/tour.store';
import { Button } from '/@/shared/components/button/button';
import { Group } from '/@/shared/components/group/group';
import { ScrollArea } from '/@/shared/components/scroll-area/scroll-area';
import { Stack } from '/@/shared/components/stack/stack';
import { Text } from '/@/shared/components/text/text';
import { useLocalStorage } from '/@/shared/hooks/use-local-storage';

const WAIT_FOR_LOCAL_STORAGE = 1000 * 2;
const RELEASE_NOTES_MODAL_ID = 'release-notes';

// packed into the app, so the notes need no network and no old GitHub release
const VERSIONS = parseChangelog(changelog);

/** **bold** is the only mark the notes use. */
const rich = (text: string) =>
    text.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

interface ReleaseNotesContentProps {
    onDismiss: () => void;
}

/** Every version's notes, newest first: who skipped some versions can read what they brought. */
const ReleaseNotesContent = ({ onDismiss }: ReleaseNotesContentProps) => {
    const { t } = useTranslation();

    return (
        <Stack gap="md">
            <ScrollArea style={{ height: '400px' }}>
                <Stack gap="xl">
                    {VERSIONS.map(({ blocks, date, version }) => (
                        <Stack gap="xs" key={version}>
                            <Group align="baseline" gap="sm">
                                <Text fw={700} size="xl">
                                    {version}
                                </Text>
                                <Text isMuted size="sm">
                                    {date}
                                </Text>
                            </Group>
                            {blocks.map((block, i) =>
                                block.type === 'list' ? (
                                    <ul key={i}>
                                        {block.items.map((item) => (
                                            <li key={item}>
                                                <Text lh="1.5">{rich(item)}</Text>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <Text fw={block.type === 'heading' ? 700 : 400} key={i}>
                                        {rich(block.text)}
                                    </Text>
                                ),
                            )}
                        </Stack>
                    ))}
                </Stack>
            </ScrollArea>
            <Group justify="flex-end">
                <Button onClick={onDismiss} variant="filled">
                    {t('common.dismiss')}
                </Button>
            </Group>
        </Stack>
    );
};

interface ReleaseNotesModalContentWrapperProps {
    setDismissRef?: (dismiss: (() => void) | undefined) => void;
}

const ReleaseNotesModalContentWrapper = ({
    setDismissRef,
}: ReleaseNotesModalContentWrapperProps) => {
    const { version } = packageJson;
    const [, setValue] = useLocalStorage({ key: 'version' });

    const handleDismiss = useCallback(() => {
        setValue(version);
        closeModal(RELEASE_NOTES_MODAL_ID);
    }, [setValue, version]);

    useEffect(() => {
        setDismissRef?.(handleDismiss);
        return () => setDismissRef?.(undefined);
    }, [handleDismiss, setDismissRef]);

    return <ReleaseNotesContent onDismiss={handleDismiss} />;
};

export const openReleaseNotesModal = (title: string) => {
    const dismissRef = { current: null as (() => void) | null };

    openModal({
        children: (
            <ReleaseNotesModalContentWrapper
                setDismissRef={(fn) => {
                    dismissRef.current = fn ?? null;
                }}
            />
        ),
        modalId: RELEASE_NOTES_MODAL_ID,
        onClose: () => dismissRef.current?.(),
        size: 'xl',
        title,
    });
};

export const ReleaseNotesModal = () => {
    const { version } = packageJson;
    const { t } = useTranslation();
    const dismissRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        let cancelled = false;

        const timeoutId = setTimeout(() => {
            runReleaseNotesStartup({
                fetchNotes: async () =>
                    VERSIONS.some((entry) => entry.version === version) ? version : null,
                gate: releaseNotesGate,
                isCancelled: () => cancelled,
                now: Date.now,
                open: (onClosed) =>
                    openModal({
                        children: (
                            <ReleaseNotesModalContentWrapper
                                setDismissRef={(fn) => {
                                    dismissRef.current = fn ?? null;
                                }}
                            />
                        ),
                        modalId: RELEASE_NOTES_MODAL_ID,
                        onClose: () => {
                            dismissRef.current?.();
                            onClosed();
                        },
                        size: 'xl',
                        title: t('common.newVersion', { version }) as string,
                    }),
                readStored: () => localStorage.getItem('version'),
                saveVersion: () => localStorage.setItem('version', JSON.stringify(version)),
                tourBusy: () => isOfferOpen() || Boolean(useTourStore.getState().run),
                version,
            });
        }, WAIT_FOR_LOCAL_STORAGE);

        return () => {
            cancelled = true;
            clearTimeout(timeoutId);
        };
    }, [t, version]);

    return null;
};
