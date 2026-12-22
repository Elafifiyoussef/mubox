import { persist } from 'zustand/middleware';
import { createWithEqualityFn } from 'zustand/traditional';

/**
 * Sample mode: Library Health shows made-up data in a chosen state instead of asking the backend, to look
 * at every screen with real-looking values. Nothing is sent to the backend while it is on.
 */
export const SAMPLE_SCENARIOS = [
    'done',
    'running',
    'starting',
    'sourcesDown',
    'stopped',
    'failed',
    'nothing',
    'firstRun',
    'empty',
    'unreachable',
] as const;

export type SampleScenario = (typeof SAMPLE_SCENARIOS)[number];

interface SampleModeState {
    enabled: boolean;
    scenario: SampleScenario;
    setEnabled: (enabled: boolean) => void;
    setScenario: (scenario: SampleScenario) => void;
}

export const useSampleModeStore = createWithEqualityFn<SampleModeState>()(
    persist(
        (set) => ({
            enabled: true,
            scenario: 'done',
            setEnabled: (enabled) => set({ enabled }),
            setScenario: (scenario) => set({ scenario }),
        }),
        {
            // a switch saved off before it started on is turned on again once
            migrate: (saved) => ({ ...(saved as SampleModeState), enabled: true }),
            name: 'store_mubox_samples',
            version: 2,
        },
    ),
);

/** `VITE_MUBOX_SAMPLES=true` keeps it on whatever the switch says. */
const forcedOn = import.meta.env.VITE_MUBOX_SAMPLES === 'true';

export const isSampleMode = () => forcedOn || useSampleModeStore.getState().enabled;

export const useIsSampleMode = () => useSampleModeStore((state) => forcedOn || state.enabled);

export const sampleScenario = () => useSampleModeStore.getState().scenario;
