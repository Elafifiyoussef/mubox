import type { TrashItem } from '/@/renderer/features/mubox/api/types';

export const trashProblem = (item: Pick<TrashItem, 'in_library' | 'problem'>) =>
    item.problem ?? (item.in_library ? 'again' : 'gone');
