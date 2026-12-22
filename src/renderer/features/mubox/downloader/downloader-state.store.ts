import { createWithEqualityFn } from 'zustand/traditional';

import { CheckedItem } from '/@/renderer/features/mubox/downloader/types';
import { ParsedLink } from '/@/renderer/features/mubox/lib/links';

/** An edited chip that is no valid link stays in place, marked, so it can be edited again; it is never checked. */
export type LinkChip = InvalidChip | ParsedLink;

/** Kept in memory only, so it survives a page change but not an app restart. */
interface DownloaderState {
    checked: CheckedItem[];
    checking: boolean;
    chips: LinkChip[];
    clear: () => void;
    /** Clear finished time, in seconds like mubox's times. */
    cleared: number;
    clearFinished: () => void;
    rest: string;
    setChecked: (next: ((current: CheckedItem[]) => CheckedItem[]) | CheckedItem[]) => void;
    setChecking: (checking: boolean) => void;
    setLinks: (chips: LinkChip[], rest: string) => void;
    setSince: (since: number) => void;
    /** When Download started the current batch, in seconds like mubox's times; 0 when not known. */
    since: number;
}

interface InvalidChip {
    invalid: true;
    text: string;
}

export const isInvalidChip = (chip: LinkChip): chip is InvalidChip => 'invalid' in chip;

export const linksText = (chips: LinkChip[], rest: string) =>
    [...chips.flatMap((chip) => (isInvalidChip(chip) ? [] : [chip.url])), rest.trim()]
        .filter(Boolean)
        .join('\n');

export const useDownloaderStore = createWithEqualityFn<DownloaderState>()((set) => ({
    checked: [],
    checking: false,
    chips: [],
    clear: () => set({ checked: [], chips: [], rest: '' }),
    cleared: 0,
    clearFinished: () => set({ cleared: Date.now() / 1000, since: 0 }),
    rest: '',
    setChecked: (next) =>
        set((state) => ({ checked: typeof next === 'function' ? next(state.checked) : next })),
    setChecking: (checking) => set({ checking }),
    setLinks: (chips, rest) => set({ chips, rest }),
    setSince: (since) => set({ since }),
    since: 0,
}));
