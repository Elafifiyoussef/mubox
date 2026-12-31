import type { TrashItem } from '/@/renderer/features/mubox/api/types';

export const trashProblem = (item: Pick<TrashItem, 'in_library' | 'problem'>) =>
    item.problem ?? (item.in_library ? 'again' : 'gone');

/** Every different reason a restore gave, for one message. */
export const restoreReasons = (failed: { error: string }[]) =>
    Array.from(new Set(failed.map((item) => item.error.replace(/\.$/, '')))).join('. ');
