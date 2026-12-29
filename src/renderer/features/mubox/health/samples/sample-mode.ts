import { persist } from 'zustand/middleware';
import { createWithEqualityFn } from 'zustand/traditional';

import {
    defaultSampleMode,
    migrateSampleMode,
    SAMPLE_MODE_VERSION,
} from '/@/renderer/features/mubox/health/samples/sample-mode-saved';
import { isTourRunning } from '/@/renderer/features/tours/store/tour.store';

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
            ...defaultSampleMode(),
            setEnabled: (enabled) => set({ enabled }),
            setScenario: (scenario) => set({ scenario }),
        }),
        {
            migrate: (saved, version) => migrateSampleMode(saved as SampleModeState, version),
            name: 'store_mubox_samples',
            version: SAMPLE_MODE_VERSION,
        },
    ),
);

/** `VITE_MUBOX_SAMPLES=true` keeps it on whatever the switch says. */
const forcedOn = import.meta.env.VITE_MUBOX_SAMPLES === 'true';

const switchedOn = () => forcedOn || useSampleModeStore.getState().enabled;

/** The tour shows the samples too, so each step has something to point at, also in a new library. */
export const isSampleMode = () => switchedOn() || isTourRunning('health');

/** Only the tour shows samples: nothing can be clicked, so a change on its way is a real one. */
export const isTourSampleOnly = () => isTourRunning('health') && !switchedOn();

export const useIsSampleMode = () => useSampleModeStore((state) => forcedOn || state.enabled);

export const sampleScenario = (): SampleScenario =>
    isTourRunning('health') ? 'done' : useSampleModeStore.getState().scenario;
