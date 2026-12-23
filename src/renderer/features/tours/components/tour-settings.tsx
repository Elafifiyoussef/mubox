import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import '/@/renderer/features/mubox/i18n/register';
import {
    SettingOption,
    SettingsSection,
} from '/@/renderer/features/settings/components/settings-section';
import { useTourActions, useTourStore } from '/@/renderer/features/tours/store/tour.store';
import { Switch } from '/@/shared/components/switch/switch';

export const TourSettings = memo(() => {
    const { t } = useTranslation();
    const autoOffer = useTourStore((state) => state.autoOffer);
    const { setAutoOffer } = useTourActions();

    const options: SettingOption[] = [
        {
            control: (
                <Switch
                    aria-label={t('mubox.tours.settings.autoOffer')}
                    checked={autoOffer}
                    data-testid="tour-auto-offer"
                    onChange={(event) => setAutoOffer(event.currentTarget.checked)}
                />
            ),
            description: t('mubox.tours.settings.autoOfferDescription'),
            title: t('mubox.tours.settings.autoOffer'),
        },
    ];

    return <SettingsSection options={options} title={t('mubox.tours.settings.title')} />;
});
