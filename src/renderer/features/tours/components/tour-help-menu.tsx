import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { useVisibleMuboxItems } from '/@/renderer/features/mubox/hooks/use-visible-mubox-items';
import '/@/renderer/features/mubox/i18n/register';
import { useTourActions, useTourStore } from '/@/renderer/features/tours/store/tour.store';
import { tourMenuEntries } from '/@/renderer/features/tours/tour-logic';
import { getTour, tours } from '/@/renderer/features/tours/tour-registry';
import { ContextMenu } from '/@/shared/components/context-menu/context-menu';

/**
 * Help in the app menu: replay any tour (finished ones are ticked) or restart them all. A screen's tour
 * opens that screen, and is listed only for people who may open it.
 */
export const TourHelpMenu = () => {
    const { t } = useTranslation();
    const actions = useTourActions();
    const progress = useTourStore((state) => state.progress);
    const navigate = useNavigate();
    const pages = useVisibleMuboxItems();
    const entries = tourMenuEntries(
        tours.filter((tour) => !tour.screen || pages.some((page) => page.to === tour.screen)),
        progress,
    );

    const play = (tourId: string) => {
        // first, so the screen finds its tour running and doesn't start it again
        actions.start(tourId);
        const screen = getTour(tourId)?.screen;
        if (screen) navigate(screen);
    };

    return (
        <ContextMenu.Submenu>
            <ContextMenu.SubmenuTarget>
                <ContextMenu.Item
                    leftIcon="help"
                    onSelect={(event) => event.preventDefault()}
                    rightIcon="arrowRightS"
                >
                    {t('mubox.tours.menu.help')}
                </ContextMenu.Item>
            </ContextMenu.SubmenuTarget>
            <ContextMenu.SubmenuContent>
                <ContextMenu.Label>{t('mubox.tours.menu.tours')}</ContextMenu.Label>
                {entries.map((entry) => (
                    <ContextMenu.Item
                        key={entry.id}
                        leftIcon={entry.finished ? 'check' : 'mediaPlay'}
                        onSelect={() => play(entry.id)}
                    >
                        {t(entry.titleKey)}
                    </ContextMenu.Item>
                ))}
                <ContextMenu.Divider />
                <ContextMenu.Item leftIcon="refresh" onSelect={actions.restartAll}>
                    {t('mubox.tours.menu.restartAll')}
                </ContextMenu.Item>
            </ContextMenu.SubmenuContent>
        </ContextMenu.Submenu>
    );
};
