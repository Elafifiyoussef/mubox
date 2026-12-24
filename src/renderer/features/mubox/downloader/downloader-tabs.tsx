import { useTranslation } from 'react-i18next';
import { LuActivity, LuHistory } from 'react-icons/lu';

import { useDownloaderViewStore } from '/@/renderer/features/mubox/downloader/downloader-view.store';
import { TabBar } from '/@/renderer/features/mubox/health/tab-row';

export const DownloaderTabs = () => {
    const { t } = useTranslation();
    const recentOpen = useDownloaderViewStore((state) => state.recentOpen);
    const setRecentOpen = useDownloaderViewStore((state) => state.setRecentOpen);

    return (
        <TabBar
            data={[
                {
                    icon: LuActivity,
                    label: t('mubox.downloader.activity.title'),
                    value: 'activity',
                },
                { icon: LuHistory, label: t('mubox.downloader.activity.recent'), value: 'recent' },
            ]}
            onChange={(value) => setRecentOpen(value === 'recent')}
            value={recentOpen ? 'recent' : 'activity'}
        />
    );
};
