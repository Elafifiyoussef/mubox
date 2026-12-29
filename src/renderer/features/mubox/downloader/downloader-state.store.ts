import { createWithEqualityFn } from 'zustand/traditional';

import { TOUR_CHECKED } from '/@/renderer/features/mubox/downloader/tour-sample';
import { CheckedItem } from '/@/renderer/features/mubox/downloader/types';
import { ParsedLink } from '/@/renderer/features/mubox/lib/links';
import { useTourSample } from '/@/renderer/features/tours/hooks/use-feature-tour';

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
    /** Links the last Check couldn't read, by url, with the plain reason; shown on their chips for a moment. */
    linkErrors: Record<string, string>;
    rest: string;
    setChecked: (next: ((current: CheckedItem[]) => CheckedItem[]) | CheckedItem[]) => void;
    setChecking: (checking: boolean) => void;
    setLinkErrors: (linkErrors: Record<string, string>) => void;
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
    linkErrors: {},
    rest: '',
    setChecked: (next) =>
        set((state) => ({ checked: typeof next === 'function' ? next(state.checked) : next })),
    setChecking: (checking) => set({ checking }),
    setLinkErrors: (linkErrors) => set({ linkErrors }),
    setLinks: (chips, rest) => set({ chips, rest }),
    setSince: (since) => set({ since }),
    since: 0,
}));

/** The songs found: the tour's own while it runs. */
export const useCheckedItems = () => {
    const checked = useDownloaderStore((state) => state.checked);
    return useTourSample('downloader') ? TOUR_CHECKED : checked;
};
