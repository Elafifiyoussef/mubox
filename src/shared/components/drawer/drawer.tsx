import { Drawer as MantineDrawer, DrawerProps as MantineDrawerProps } from '@mantine/core';
import { t } from 'i18next';
import { ReactNode } from 'react';

interface DrawerProps extends MantineDrawerProps {
    children?: ReactNode;
}

export const Drawer = ({ children, ...props }: DrawerProps) => {
    return (
        <MantineDrawer
            {...props}
            closeButtonProps={{ 'aria-label': t('common.close'), ...props.closeButtonProps }}
        >
            {children}
        </MantineDrawer>
    );
};
