/**
 * Source names as the backend sends them, made safe to look up. No imports on purpose: unit tested
 * with Node's built-in runner (source-names.test.ts).
 */

/** "utaitedb.net" and "youtube music" as i18next keys: a dot would be read as a deeper level. */
export const sourceKey = (source: string) => source.toLowerCase().replace(/[^a-z0-9]+/g, '_');

/** The sites whose data is CC BY: a name taken from one of them is credited with a link to its entry. */
export const CREDIT_SITES = ['vocadb.net', 'utaitedb.net', 'touhoudb.com'] as const;

export const isCreditSite = (source: null | string | undefined) =>
    !!source && (CREDIT_SITES as readonly string[]).includes(source);

/** The entry's address when it is on the very site the name comes from, else null. */
export const entryLink = (
    source: null | string | undefined,
    url: null | string | undefined,
): null | string => {
    if (!url || !isCreditSite(source)) return null;
    try {
        const parsed = new URL(url);
        const plain =
            parsed.protocol === 'https:' &&
            parsed.host === source &&
            !parsed.username &&
            !parsed.password;
        return plain ? parsed.href : null;
    } catch {
        return null;
    }
};

/** The credit a card shows when one of its values comes from a credit site, with the entry's link when known. */
export const nameCredit = (
    sources: (null | string | undefined)[],
    identity: null | undefined | { source?: null | string; url?: null | string },
): null | { site: string; url: null | string } => {
    const site = sources.find(isCreditSite);
    if (!site) return null;
    return { site, url: identity?.source === site ? entryLink(site, identity.url) : null };
};
