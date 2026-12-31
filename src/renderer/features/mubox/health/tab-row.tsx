import { IconType } from 'react-icons';

import styles from './health.module.css';

import { Button } from '/@/shared/components/button/button';
import { useElementSize } from '/@/shared/hooks/use-element-size';

interface TabBarProps extends TabRowProps {
    /** The anchor a tour points at. */
    'data-tour'?: string;
}

interface TabRowProps {
    data: { count?: number; icon?: IconType; label: string; value: string }[];
    onChange: (value: string) => void;
    value: string;
}

interface TabsProps extends TabRowProps {
    /** Icons and counts only, each name shown on hover. */
    compact?: boolean;
}

/** A row of plain buttons, like most of the app's: the picked one in the theme's color. */
export const TabRow = ({ compact, data, onChange, value }: TabsProps) => (
    <div className={styles.tabRow} role="tablist">
        {data.map((tab) => (
            <Button
                aria-label={compact ? tab.label : undefined}
                aria-selected={tab.value === value}
                className={tab.value === value ? styles.tabActive : undefined}
                classNames={
                    compact && tab.count === undefined ? { section: styles.tabIconOnly } : undefined
                }
                key={tab.value}
                leftSection={tab.icon && <tab.icon size="1.15em" />}
                onClick={() => onChange(tab.value)}
                px={compact ? 'sm' : undefined}
                role="tab"
                tooltip={compact ? { label: tab.label } : undefined}
                variant="subtle"
            >
                {compact ? tab.count : tab.label}
            </Button>
        ))}
    </div>
);

/** A page's tabs: a bar under its header, with a line below. */
export const TabBar = ({ 'data-tour': anchor, ...props }: TabBarProps) => (
    <div className={styles.bar} data-tour={anchor}>
        <FittingTabRow {...props} />
    </div>
);

/** The same row, on one line: icons only when the names don't fit. An unseen copy tells how wide they are. */
const FittingTabRow = (props: TabRowProps) => {
    const { ref: roomRef, width: room } = useElementSize();
    const { ref: namesRef, width: names } = useElementSize();
    return (
        <div className={styles.tabFit} ref={roomRef}>
            <TabRow {...props} compact={room > 0 && names > room} />
            <div aria-hidden className={styles.tabMeasure}>
                <div className={styles.tabNames} ref={namesRef}>
                    <TabRow {...props} />
                </div>
            </div>
        </div>
    );
};
