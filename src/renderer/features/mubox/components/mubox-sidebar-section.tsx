import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ReactNode, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import styles from './sidebar-status.module.css';

import {
    cleanupKeys,
    cleanupQueries,
    startDailyCleanup,
} from '/@/renderer/features/mubox/api/cleanup-api';
import { muboxNavItems } from '/@/renderer/features/mubox/components/mubox-nav-items';
import {
    SidebarStatusDot,
    SidebarStatusMark,
} from '/@/renderer/features/mubox/components/sidebar-status';
import {
    SidebarStatus,
    useDownloaderStatus,
    useHealthStatus,
} from '/@/renderer/features/mubox/components/use-sidebar-status';
import { openAutoFixQuestion } from '/@/renderer/features/mubox/health/auto-fix-question';
import { useMuboxAccess } from '/@/renderer/features/mubox/hooks/use-mubox-access';
import { useMuboxServerProbe } from '/@/renderer/features/mubox/hooks/use-mubox-probe';
import '/@/renderer/features/mubox/i18n/register';
import { CollapsedSidebarItem } from '/@/renderer/features/sidebar/components/collapsed-sidebar-item';
import { SidebarItem } from '/@/renderer/features/sidebar/components/sidebar-item';
import { Accordion } from '/@/shared/components/accordion/accordion';
import { Badge } from '/@/shared/components/badge/badge';
import { Group } from '/@/shared/components/group/group';
import { Icon } from '/@/shared/components/icon/icon';
import { Text } from '/@/shared/components/text/text';

const useVisibleMuboxItems = () => {
    const { isAdmin, isSupported } = useMuboxAccess();

    if (!isSupported) return [];
    return muboxNavItems.filter((item) => !item.adminOnly || isAdmin);
};

// once per app start, whichever sidebar mounts first
let dailyCleanupAsked = false;
let autoFixAsked = false;

/**
 * The library cleanup's daily run starts here, in the background, once per app start (the backend
 * skips it when it is off or already ran today), the question about auto-fix is asked here after a
 * library's first run, and the summary behind the Library Health entry is kept fresh.
 */
const useDailyCleanup = (isAdmin: boolean) => {
    const queryClient = useQueryClient();
    const { data } = useQuery({
        ...cleanupQueries.summary(),
        enabled: isAdmin,
        refetchInterval: (query) => (query.state.data?.status.running ? 2000 : 5 * 60_000),
    });

    const { data: settings } = useQuery({ ...cleanupQueries.settings(), enabled: isAdmin });
    // an empty library has nothing to fix on its own yet: ask once a run has checked a song
    const firstRunDone =
        !!data && !data.status.running && data.status.run?.state === 'done' && data.checked > 0;
    useEffect(() => {
        // a library's first run only made suggestions: ask once whether sure fixes may apply on their own
        if (!firstRunDone || !settings || settings.auto_apply_set || autoFixAsked) return;
        autoFixAsked = true;
        openAutoFixQuestion();
    }, [firstRunDone, settings]);

    useEffect(() => {
        if (!isAdmin || dailyCleanupAsked) return;
        dailyCleanupAsked = true;
        startDailyCleanup()
            .then(() => queryClient.invalidateQueries({ queryKey: cleanupKeys.summary() }))
            .catch(() => {
                // an older backend without the cleanup: nothing to start
            });
    }, [isAdmin, queryClient]);
};

interface MuboxSidebarSectionProps {
    /** `collapsed` renders the icon rail entries used by the collapsed sidebar. */
    variant?: 'collapsed' | 'expanded';
}

/**
 * Self-contained mubox navigation. In `expanded` form it is an Accordion.Item, so it must be mounted
 * inside the sidebar's Accordion. Renders nothing unless the current user may see at least one
 * mubox page, so upstream sidebars can mount it unconditionally.
 */
export const MuboxSidebarSection = ({ variant = 'expanded' }: MuboxSidebarSectionProps) => {
    const { t } = useTranslation();
    const items = useVisibleMuboxItems();
    const showsHealth = items.some((item) => item.id === 'health');
    useDailyCleanup(showsHealth);
    const statuses: Record<string, SidebarStatus | undefined> = {
        download: useDownloaderStatus(items.length > 0),
        health: useHealthStatus(showsHealth),
    };
    // servers saved before the connect flow have no mubox address yet: find it (desktop app)
    useMuboxServerProbe();
    // the mubox pages talk to the server: grey them out while it cannot be reached

    if (items.length === 0) return null;

    if (variant === 'collapsed') {
        const withDot = (id: string, icon: ReactNode) => {
            const status = statuses[id];
            return status ? <SidebarStatusDot status={status}>{icon}</SidebarStatusDot> : icon;
        };
        return (
            <>
                {items.map((item) => (
                    <CollapsedSidebarItem
                        activeIcon={withDot(
                            item.id,
                            <Icon color="primary" icon={item.icon} size="2xl" />,
                        )}
                        component={NavLink}
                        icon={withDot(item.id, <Icon color="muted" icon={item.icon} size="2xl" />)}
                        key={item.id}
                        label={t(item.labelKey)}
                        route={item.to}
                        to={item.to}
                    />
                ))}
            </>
        );
    }

    return (
        <Accordion.Item data-tour="nav-mubox" value="mubox">
            <Accordion.Control>
                <Text fw={500} variant="secondary">
                    {t('mubox.nav.title')}
                </Text>
            </Accordion.Control>
            <Accordion.Panel>
                {items.map((item) => {
                    const status = statuses[item.id];
                    return (
                        <SidebarItem className={styles.item} key={item.id} to={item.to}>
                            <Group className={styles.row} gap="md" wrap="nowrap">
                                <Icon icon={item.icon} />
                                {t(item.labelKey)}
                                {status && status.attention > 0 && (
                                    <Badge size="sm">{status.attention}</Badge>
                                )}
                                {status && <SidebarStatusMark status={status} />}
                            </Group>
                        </SidebarItem>
                    );
                })}
            </Accordion.Panel>
        </Accordion.Item>
    );
};
