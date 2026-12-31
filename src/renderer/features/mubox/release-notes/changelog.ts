/**
 * Reads CHANGELOG.md for the release notes window. No imports on purpose: unit tested with Node's built-in
 * runner (changelog.test.ts).
 */

export type ChangelogBlock =
    { items: string[]; type: 'list' } | { text: string; type: 'heading' | 'text' };

export interface ChangelogVersion {
    blocks: ChangelogBlock[];
    date: string;
    version: string;
}

/** "## X.Y.Z - date" starts a version; "###" a group; "- " an item. Comments are left out. */
export const parseChangelog = (markdown: string): ChangelogVersion[] => {
    const versions: ChangelogVersion[] = [];
    for (const line of markdown.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
        const start = line.match(/^## (\d+\.\d+\.\d+) - (.+)$/);
        if (start) {
            versions.push({ blocks: [], date: start[2].trim(), version: start[1] });
            continue;
        }
        const blocks = versions[versions.length - 1]?.blocks;
        if (!blocks || !line.trim()) continue;
        if (line.startsWith('### ')) {
            blocks.push({ text: line.slice(4), type: 'heading' });
        } else if (line.startsWith('- ')) {
            const last = blocks[blocks.length - 1];
            if (last?.type === 'list') last.items.push(line.slice(2));
            else blocks.push({ items: [line.slice(2)], type: 'list' });
        } else {
            blocks.push({ text: line, type: 'text' });
        }
    }
    return versions;
};
