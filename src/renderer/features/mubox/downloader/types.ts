import { CheckEntry, CheckItem } from '/@/renderer/features/mubox/api/types';
import { startPicks } from '/@/renderer/features/mubox/lib/activity-items';

/** A /check result plus the local selection state. */
export type CheckedItem = Omit<CheckItem, 'entries'> & {
    entries?: SelectableCheckEntry[];
    /** playlist: the video list is expanded */
    open: boolean;
    /** playlist: shown (and downloaded) last song first */
    reversed: boolean;
    selected: boolean;
};

/** `selected`: the song is picked; none picked downloads the whole list (never the songs already owned). */
export type SelectableCheckEntry = CheckEntry & { selected: boolean };

export const toCheckedItem = (item: CheckItem): CheckedItem =>
    startPicks({
        ...item,
        entries: item.entries?.map((entry) => ({ ...entry, selected: false })),
        open: false,
        reversed: false,
        selected: item.status === 'ok',
    });
