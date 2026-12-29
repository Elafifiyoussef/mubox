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

export interface ToolbarAction {
    danger?: boolean;
    /** Opens this address instead of running onClick. */
    href?: string;
    icon: AppIconSelection;
    key: string;
    label: string;
    onClick: () => void;
    /** Filled with the theme's color, like Download. */
    primary?: boolean;
}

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

export const ListFoot = ({
    actions,
    children,
    trailing,
}: {
    actions: ToolbarAction[];
    children?: ReactNode;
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
                        variant={action.primary ? 'filled' : 'subtle'}
                    >
                        {action.label}
                    </Button>
                ))}
            </div>
        )}
        {trailing && <div className={styles.listFootTrailing}>{trailing}</div>}
    </div>
);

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
        <div className={styles.toolbar} data-tour="downloader-progress">
            <div className={styles.toolbarSide}>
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
                            iconProps={{ fill: filtered ? 'primary' : undefined, size: 'lg' }}
                            title={t('mubox.downloader.toolbar.filter')}
                            variant="subtle"
                        />
                    </DropdownMenu.Target>
                    <DropdownMenu.Dropdown>
                        {list === 'activity'
                            ? STATUSES.map((status) => (
                                  <FilterChoice
                                      key={status}
                                      label={t(`mubox.downloader.toolbar.status.${status}`)}
                                      onToggle={() =>
                                          setView(list, {
                                              statuses: toggleChoice(view.statuses, status),
                                          })
                                      }
                                      ticked={view.statuses.includes(status)}
                                  />
                              ))
                            : sources.map((source) => (
                                  <FilterChoice
                                      key={source || '-'}
                                      label={source || t('mubox.downloader.toolbar.noSource')}
                                      onToggle={() =>
                                          setView(list, {
                                              sources: toggleChoice(view.sources, source),
                                          })
                                      }
                                      ticked={view.sources.includes(source)}
                                  />
                              ))}
                        {filtered && (
                            <>
                                <DropdownMenu.Divider />
                                <DropdownMenu.Item
                                    leftSection={<Icon icon="x" />}
                                    onClick={() => setView(list, { sources: [], statuses: [] })}
                                >
                                    {t('mubox.downloader.toolbar.clear')}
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
