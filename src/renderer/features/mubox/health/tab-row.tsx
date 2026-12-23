import { IconType } from 'react-icons';

import styles from './health.module.css';

import { Button } from '/@/shared/components/button/button';

interface TabRowProps {
    data: { icon?: IconType; label: string; value: string }[];
    onChange: (value: string) => void;
    value: string;
}

/** A row of plain buttons, like most of the app's: the picked one in the theme's color. */
export const TabRow = ({ data, onChange, value }: TabRowProps) => (
    <div className={styles.tabRow} role="tablist">
        {data.map((tab) => (
            <Button
                aria-selected={tab.value === value}
                className={tab.value === value ? styles.tabActive : undefined}
                key={tab.value}
                leftSection={tab.icon && <tab.icon size="1.15em" />}
                onClick={() => onChange(tab.value)}
                role="tab"
                variant="subtle"
            >
                {tab.label}
            </Button>
        ))}
    </div>
);
