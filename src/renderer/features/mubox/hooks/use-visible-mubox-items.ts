import { muboxNavItems } from '/@/renderer/features/mubox/components/mubox-nav-items';
import { useMuboxAccess } from '/@/renderer/features/mubox/hooks/use-mubox-access';

/** The mubox pages this user may open. */
export const useVisibleMuboxItems = () => {
    const { isAdmin, isSupported } = useMuboxAccess();

    if (!isSupported) return [];
    return muboxNavItems.filter((item) => !item.adminOnly || isAdmin);
};
