import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './downloader.module.css';

import {
    ListName,
    useDownloaderViewStore,
} from '/@/renderer/features/mubox/downloader/downloader-view.store';
import { ItemStatus, SortKey, toggleChoice } from '/@/renderer/features/mubox/lib/activity-items';
import { ActionIcon } from '/@/shared/components/action-icon/action-icon';
import { Button } from '/@/shared/components/button/button';
import { Checkbox } from '/@/shared/components/checkbox/checkbox';
import { Divider } from '/@/shared/components/divider/divider';
import { DropdownMenu } from '/@/shared/components/dropdown-menu/dropdown-menu';
import { AppIconSelection, Icon } from '/@/shared/components/icon/icon';

/** One action on a whole list (Cancel all, Retry all, Clear all) or, in a ⋮ menu, on one song. */
export interface ToolbarAction {
    danger?: boolean;
    /** opens this address (YouTube) instead of running onClick */
    href?: string;
    icon: AppIconSelection;
    key: string;
    label: string;
    onClick: () => void;
}

/** The items of a ⋮ menu; one with an address opens it (on YouTube) like a link. */
export const MenuItems = ({ actions }: { actions: ToolbarAction[] }) => (
    <>
        {actions.map((action) => {
            const icon = <Icon color={action.danger ? 'error' : undefined} icon={action.icon} />;
            return action.href ? (
                <DropdownMenu.Item
                    component="a"
                    href={action.href}
                    key={action.key}
                    leftSection={icon}
                    rel="noopener noreferrer"
                    target="_blank"
                >
                    {action.label}
                </DropdownMenu.Item>
            ) : (
                <DropdownMenu.Item
                    isDanger={action.danger}
                    key={action.key}
                    leftSection={icon}
                    onClick={action.onClick}
                >
                    {action.label}
                </DropdownMenu.Item>
            );
        })}
    </>
);

/**
 * The row under a list: its actions as plain text buttons, the ones that apply now (Cancel all while songs wait,
 * Retry all and Clear all failed when some failed...), so they are one click away; `children` (See all, the same
 * button) goes first. All of them are the library's View more button, so every one has the same padding.
 */
export const ListFoot = ({
    actions,
    children,
    trailing,
}: {
    actions: ToolbarAction[];
    children?: ReactNode;
    /** at the right end of the row: the main action (Download, for the found songs that are picked) */
    trailing?: ReactNode;
}) => (
    <div className={styles.listFoot}>
        {children}
        {actions.length > 0 && (
            <div className={styles.listFootActions}>
                {actions.map((action) => (
                    <Button
                        className={styles.button}
                        key={action.key}
                        onClick={action.onClick}
                        size="compact-sm"
                        variant="subtle"
                    >
                        {action.label}
                    </Button>
                ))}
            </div>
        )}
        {trailing && <div className={styles.listFootTrailing}>{trailing}</div>}
    </div>
);

/** One choice of a filter: its tick box and its name, one click on either toggles it (the menu stays open). */
const FilterChoice = ({
    label,
    onToggle,
    ticked,
}: {
    label: string;
    onToggle: () => void;
    ticked: boolean;
}) => (
    <DropdownMenu.Item
        aria-checked={ticked}
        leftSection={
            <Checkbox
                aria-hidden="true"
                checked={ticked}
                readOnly
                size="xs"
                style={{ pointerEvents: 'none' }}
                tabIndex={-1}
            />
        }
        onClick={onToggle}
        role="menuitemcheckbox"
    >
        {label}
    </DropdownMenu.Item>
);

const SORTS: SortKey[] = ['status', 'newest', 'oldest', 'name', 'artist', 'source'];
const STATUSES: ItemStatus[] = ['found', 'progress', 'failed', 'check', 'done', 'owned'];

/**
 * The bar over Activity and Recently downloaded, laid out and drawn like the library pages' bar (Albums, Tracks):
 * on the left an optional mark (the batch ring) and a line, then the order and the filter; on the right cards or
 * rows. Its buttons have no background until hovered. Activity filters by status, Recently downloaded by album or playlist (`sources`),
 * and only Activity sorts by status. The actions on the whole list are in the row under it (ListFoot).
 */
export const ActivityToolbar = ({
    lead,
    list,
    sources = [],
}: {
    lead?: ReactNode;
    list: ListName;
    sources?: string[];
}) => {
    const { t } = useTranslation();
    const view = useDownloaderViewStore((state) => state[list]);
    const setView = useDownloaderViewStore((state) => state.setView);
    const sorts = list === 'activity' ? SORTS : SORTS.filter((key) => key !== 'status');
    const filtered = list === 'activity' ? view.statuses.length > 0 : view.sources.length > 0;

    return (
        <div className={styles.toolbar}>
            <div className={styles.toolbarSide}>
                {/* the line after the mark shows only while the mark does (the ring is there during a batch) */}
                {lead && (
                    <div className={styles.toolbarLead}>
                        <div className={styles.toolbarLeadItems}>{lead}</div>
                        <Divider orientation="vertical" />
                    </div>
                )}
                <DropdownMenu position="bottom-start">
                    <DropdownMenu.Target>
                        <ActionIcon
                            aria-label={t('mubox.downloader.toolbar.sort')}
                            icon="sort"
                            iconProps={{ size: 'lg' }}
                            title={t('mubox.downloader.toolbar.sort')}
                            variant="subtle"
                        />
                    </DropdownMenu.Target>
                    <DropdownMenu.Dropdown>
                        {sorts.map((key) => (
                            <DropdownMenu.Item
                                isSelected={view.sort === key}
                                key={key}
                                onClick={() => setView(list, { sort: key })}
                            >
                                {t(`mubox.downloader.toolbar.sortBy.${key}`)}
                            </DropdownMenu.Item>
                        ))}
                    </DropdownMenu.Dropdown>
                </DropdownMenu>
                <DropdownMenu closeOnItemClick={false} position="bottom-start">
                    <DropdownMenu.Target>
                        <ActionIcon
                            aria-label={t('mubox.downloader.toolbar.filter')}
                            data-active={filtered || undefined}
                            icon="filter"
                            // as the library pages' filter: the icon fills when a filter is on
                            iconProps={{ fill: filtered ? 'primary' : undefined, size: 'lg' }}
                            title={t('mubox.downloader.toolbar.filter')}
                            variant="subtle"
                        />
                    </DropdownMenu.Target>
                    <DropdownMenu.Dropdown>
                        {/* a ticked list: several can be ticked, and all are ticked until one is unticked */}
                        {list === 'activity'
                            ? STATUSES.map((status) => (
                                  <FilterChoice
                                      key={status}
                                      label={t(`mubox.downloader.toolbar.status.${status}`)}
                                      onToggle={() =>
                                          setView(list, {
                                              statuses: toggleChoice(
                                                  view.statuses,
                                                  STATUSES,
                                                  status,
                                              ),
                                          })
                                      }
                                      ticked={
                                          view.statuses.length === 0 ||
                                          view.statuses.includes(status)
                                      }
                                  />
                              ))
                            : sources.map((source) => (
                                  <FilterChoice
                                      key={source || '-'}
                                      label={source || t('mubox.downloader.toolbar.noSource')}
                                      onToggle={() =>
                                          setView(list, {
                                              sources: toggleChoice(view.sources, sources, source),
                                          })
                                      }
                                      ticked={
                                          view.sources.length === 0 || view.sources.includes(source)
                                      }
                                  />
                              ))}
                        {filtered && (
                            <>
                                <DropdownMenu.Divider />
                                <DropdownMenu.Item
                                    leftSection={<Icon icon="x" />}
                                    onClick={() => setView(list, { sources: [], statuses: [] })}
                                >
                                    {t('mubox.downloader.toolbar.showAll')}
                                </DropdownMenu.Item>
                            </>
                        )}
                    </DropdownMenu.Dropdown>
                </DropdownMenu>
            </div>
            <div className={styles.toolbarSide}>
                <ActionIcon
                    aria-label={t(
                        view.view === 'grid'
                            ? 'mubox.downloader.toolbar.showList'
                            : 'mubox.downloader.toolbar.showGrid',
                    )}
                    icon={view.view === 'grid' ? 'layoutList' : 'layoutGrid'}
                    iconProps={{ size: 'lg' }}
                    onClick={() => setView(list, { view: view.view === 'grid' ? 'list' : 'grid' })}
                    tooltip={{
                        label: t(
                            view.view === 'grid'
                                ? 'mubox.downloader.toolbar.showList'
                                : 'mubox.downloader.toolbar.showGrid',
                        ),
                    }}
                    variant="subtle"
                />
            </div>
        </div>
    );
};
