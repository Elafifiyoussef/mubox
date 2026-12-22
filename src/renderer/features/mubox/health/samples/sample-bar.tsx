import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import styles from '../health.module.css';

import { cleanupKeys } from '/@/renderer/features/mubox/api/cleanup-api';
import { openAutoFixQuestion } from '/@/renderer/features/mubox/health/auto-fix-question';
import {
    SAMPLE_SCENARIOS,
    SampleScenario,
    useIsSampleMode,
    useSampleModeStore,
} from '/@/renderer/features/mubox/health/samples/sample-mode';
import { Button } from '/@/shared/components/button/button';
import { Icon } from '/@/shared/components/icon/icon';
import { Select } from '/@/shared/components/select/select';
import { Switch } from '/@/shared/components/switch/switch';
import { Text } from '/@/shared/components/text/text';

/** Turns sample mode on or off; the cleanup lists are read again from the new place at once. */
const useSetSampleMode = () => {
    const queryClient = useQueryClient();
    const setEnabled = useSampleModeStore((state) => state.setEnabled);
    return (enabled: boolean) => {
        setEnabled(enabled);
        queryClient.resetQueries({ queryKey: cleanupKeys.all() });
    };
};

/** The switch in Settings > Library cleanup. */
export const SampleSwitch = () => {
    const { t } = useTranslation();
    const enabled = useIsSampleMode();
    const setSampleMode = useSetSampleMode();
    return (
        <Switch
            aria-label={t('mubox.cleanup.samples.title')}
            checked={enabled}
            onChange={(event) => setSampleMode(event.currentTarget.checked)}
        />
    );
};

/** Above the Library Health tabs while sample mode is on: which state the made-up data shows. */
export const SampleBar = () => {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const enabled = useIsSampleMode();
    const scenario = useSampleModeStore((state) => state.scenario);
    const setScenario = useSampleModeStore((state) => state.setScenario);
    const setSampleMode = useSetSampleMode();

    // Run now and Stop switch the state too: every list is read again in the new one
    useEffect(() => {
        if (enabled) queryClient.invalidateQueries({ queryKey: cleanupKeys.all() });
    }, [enabled, queryClient, scenario]);

    if (!enabled) return null;

    const pick = (value: null | string) => {
        if (!value) return;
        setScenario(value as SampleScenario);
        if (value === 'firstRun') openAutoFixQuestion();
    };

    return (
        <div className={styles.bar}>
            <Icon color="muted" icon="info" />
            <Text isMuted size="sm">
                {t('mubox.cleanup.samples.bar')}
            </Text>
            <Select
                aria-label={t('mubox.cleanup.samples.state')}
                data={SAMPLE_SCENARIOS.map((value) => ({
                    label: t(`mubox.cleanup.samples.scenarios.${value}`),
                    value,
                }))}
                onChange={pick}
                value={scenario}
            />
            <Button className={styles.barEnd} onClick={() => setSampleMode(false)} variant="subtle">
                {t('mubox.cleanup.samples.turnOff')}
            </Button>
        </div>
    );
};
