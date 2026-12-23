/** A piece of a changed text: it stays, it goes, or it comes. */
export interface TextPart {
    kind: 'added' | 'kept' | 'removed';
    text: string;
}

/** Dates, track numbers and the like: one changed digit is hard to spot, so these are never split. */
const NUMBERS = /^[\d\s./:-]+$/;

/** Letters that make words with their neighbours. Japanese has no spaces, so it is split anywhere. */
const inWord = (char: string | undefined) =>
    char !== undefined &&
    /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{M}\p{N}]/u.test(char);

const parts = (...list: [TextPart['kind'], string][]): TextPart[] =>
    list.filter(([, text]) => text).map(([kind, text]) => ({ kind, text }));

/** Where the short text is inside the long one without cutting a word, or -1. */
const findWhole = (long: string, short: string) => {
    for (let at = long.indexOf(short); at >= 0; at = long.indexOf(short, at + 1)) {
        const before = [...long.slice(0, at)].at(-1);
        const after = [...long.slice(at + short.length)][0];
        const [first] = short;
        const last = [...short].at(-1);
        if (!(inWord(before) && inWord(first)) && !(inWord(last) && inWord(after))) return at;
    }
    return -1;
};

/**
 * What changes between two texts. Text cut from (or put at) one or both ends is marked there, and
 * otherwise the one part that differs. A word is never cut in the middle, and two texts with little in
 * common are the whole old and the whole new one.
 */
export const diffText = (before: string, after: string): TextPart[] => {
    if (before === after) return parts(['kept', before]);
    const whole = parts(['removed', before], ['added', after]);
    if (!before || !after || (NUMBERS.test(before) && NUMBERS.test(after))) return whole;

    const cut = findWhole(before, after);
    if (cut >= 0) {
        return parts(
            ['removed', before.slice(0, cut)],
            ['kept', after],
            ['removed', before.slice(cut + after.length)],
        );
    }
    const put = findWhole(after, before);
    if (put >= 0) {
        return parts(
            ['added', after.slice(0, put)],
            ['kept', before],
            ['added', after.slice(put + before.length)],
        );
    }

    const a = [...before];
    const b = [...after];
    const shortest = Math.min(a.length, b.length);

    let start = 0;
    while (start < shortest && a[start] === b[start]) start += 1;
    while (start > 0 && inWord(a[start - 1]) && (inWord(a[start]) || inWord(b[start]))) start -= 1;

    let end = 0;
    while (end < shortest - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
    while (
        end > 0 &&
        inWord(a[a.length - end]) &&
        (inWord(a[a.length - end - 1]) || inWord(b[b.length - end - 1]))
    ) {
        end -= 1;
    }

    const shared = start + end;
    const bothSides = shared < a.length && shared < b.length;
    if (bothSides && shared * 2 < Math.max(a.length, b.length)) return whole;

    return parts(
        ['kept', a.slice(0, start).join('')],
        ['removed', a.slice(start, a.length - end).join('')],
        ['added', b.slice(start, b.length - end).join('')],
        ['kept', a.slice(a.length - end).join('')],
    );
};
