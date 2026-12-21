import { KeyboardEvent, MouseEvent, SyntheticEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './downloader.module.css';

import {
    isInvalidChip,
    LinkChip,
    linksText,
    useDownloaderStore,
} from '/@/renderer/features/mubox/downloader/downloader-state.store';
import {
    fromYoutubeMusic,
    isPersonalMix,
    ParsedLink,
    parseLink,
    rangeOf,
} from '/@/renderer/features/mubox/lib/links';
import { Button } from '/@/shared/components/button/button';
import { AppIconSelection, Icon } from '/@/shared/components/icon/icon';
import { Pill } from '/@/shared/components/pill/pill';
import { toast } from '/@/shared/components/toast/toast';

interface LinkComposerProps {
    /** the local app: "Add files..." copies audio files from this PC into the library */
    addFiles?: { isAdding: boolean; onAdd: () => void };
    isChecking: boolean;
    onCheck: () => void;
}

const PERSONAL_MIX_TOAST = 'personal-mix-toast';

/** The same link as a chip already in the box. */
const sameLink = (chip: LinkChip, link: ParsedLink) =>
    !isInvalidChip(chip) && chip.kind === link.kind && chip.id === link.id;

/** The link in one word, as a chip: where it was pasted from (YouTube Music) is kept for its icon. */
const toChip = (word: string): null | ParsedLink => {
    const link = parseLink(word);
    return link && fromYoutubeMusic(word) ? { ...link, music: true } : link;
};

/**
 * One number of a chip's range (From or Max), typed in place in the chip: Enter or leaving it keeps a whole
 * number from `min` (a bigger one than `max` becomes `max`), anything else goes back to what it was; Escape
 * goes back too. Its clicks are its own, so a double-click in it does not edit the link.
 */
const RangeField = ({
    label,
    max,
    min,
    onChange,
    value,
}: {
    label: string;
    max: number;
    min: number;
    onChange: (value: number) => void;
    value: number;
}) => {
    const [draft, setDraft] = useState(String(value));
    useEffect(() => setDraft(String(value)), [value]);

    const commit = () => {
        const number = Number.parseInt(draft, 10);
        if (Number.isFinite(number) && number >= min) {
            const next = Math.min(number, max);
            setDraft(String(next));
            if (next !== value) onChange(next);
        } else {
            setDraft(String(value));
        }
    };

    const own = (event: SyntheticEvent) => event.stopPropagation();

    return (
        <input
            aria-label={label}
            className={styles.linkChipNumber}
            inputMode="numeric"
            onBlur={commit}
            onChange={(event) => setDraft(event.currentTarget.value.replace(/\D/g, ''))}
            onClick={own}
            onDoubleClick={own}
            onKeyDown={(event) => {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    event.currentTarget.blur();
                }
                if (event.key === 'Escape') {
                    event.preventDefault();
                    setDraft(String(value));
                }
            }}
            // as wide as its digits (each one `ch` wide), so it takes no more room than the ID's text
            style={{ width: `${Math.max(draft.length, 1)}ch` }}
            title={label}
            value={draft}
        />
    );
};

/** A list's part, From and Max, typed in place in its chip after another line; nothing for a single song. */
const ChipRange = ({
    chip,
    onChange,
}: {
    chip: LinkChip;
    onChange: (change: { limit?: number; start?: number }) => void;
}) => {
    const { t } = useTranslation();
    const range = isInvalidChip(chip) ? null : rangeOf(chip);
    if (!range) return null;
    return (
        <span className={styles.linkChipRange}>
            <RangeField
                label={t('mubox.downloader.check.rangeFrom')}
                max={100_000}
                min={1}
                onChange={(start) => onChange({ start })}
                value={range.start}
            />
            <span aria-hidden="true">–</span>
            <RangeField
                label={t('mubox.downloader.check.rangeMax')}
                max={range.max}
                min={1}
                onChange={(limit) => onChange({ limit })}
                value={range.limit}
            />
        </span>
    );
};

/** What a chip holds as text, to edit it. */
const chipText = (chip: LinkChip) => (isInvalidChip(chip) ? chip.text : chip.url);

/**
 * Every finished word: a link mubox accepts becomes a chip, anything else stays text. While typing, the
 * last word is not finished until a space or Enter follows it; a paste counts as finished.
 */
const split = (text: string, finished: boolean, known: LinkChip[]) => {
    const words = text.split(/\s+/);
    const last = finished || /\s$/.test(text) ? '' : (words.pop() ?? '');
    const chips = [...known];
    const left: string[] = [];
    const personalMixes = words.filter(isPersonalMix);
    for (const word of words.filter(Boolean)) {
        const link = toChip(word);
        if (!link) left.push(word);
        else if (!chips.some((chip) => sameLink(chip, link))) chips.push(link);
    }
    // a word that is no link stays in the box, followed by a space when more is being typed after it
    const rest = [...left, last].filter(Boolean).join(' ') + (left.length && !last ? ' ' : '');
    return { chips, personalMixes, rest };
};

/**
 * What a chip says it is, in one word (where it is from is its icon): an album link (OLAK5uy_) or album page
 * (MPREb_) is a playlist to mubox, but the person knows it as an album. A Spotify link says its kind (playlist,
 * album or song); a short share link is only a link until Check follows it. A video from YouTube Music is a song.
 */
const kindOf = (chip: LinkChip) => {
    if (isInvalidChip(chip)) return 'invalid';
    if (chip.kind === 'spotify') {
        if (!chip.spotifyType) return 'link';
        return chip.spotifyType === 'track' ? 'song' : chip.spotifyType;
    }
    const isAlbum = ['MPREb_', 'OLAK5uy_'].some((prefix) => chip.id.startsWith(prefix));
    if (chip.kind === 'playlist' && isAlbum) return 'album';
    return chip.kind === 'video' && chip.music ? 'song' : chip.kind;
};

/** Where a chip's link is from, as its icon; text that is no link has the warning one. */
const iconOf = (chip: LinkChip): AppIconSelection => {
    if (isInvalidChip(chip)) return 'warn';
    if (chip.kind === 'spotify') return 'brandSpotify';
    return chip.music ? 'brandYouTubeMusic' : 'brandYouTube';
};

/**
 * The link box, with Add files (the local app) and Find songs inside it at its bottom right. Each link mubox accepts becomes a boxy chip inside the box, with its kind
 * (video, playlist, album, mix or a Spotify kind) and an x; typing goes on after the last chip, and the chips wrap. Space or
 * Enter ends a link, a paste of several links gives several chips, Backspace in an empty box takes the last
 * chip away, Ctrl/Cmd + Enter checks. A double-click on a chip turns it back into text in its place: Enter or
 * leaving it makes chips of it again (what is no link stays a chip marked as such, never checked), Escape keeps the
 * chip as it was. The chips and text live in the Downloader's store (downloader-state.store), so they are still
 * there after a visit to another page; the plain text mubox checks is linksText of them.
 */
export const LinkComposer = ({ addFiles, isChecking, onCheck }: LinkComposerProps) => {
    const { t } = useTranslation();
    const chips = useDownloaderStore((state) => state.chips);
    const rest = useDownloaderStore((state) => state.rest);
    const update = useDownloaderStore((state) => state.setLinks);
    const value = linksText(chips, rest);
    const pasted = useRef(false);
    const input = useRef<HTMLInputElement>(null);
    // My Mix links already warned about, so a link left in the box warns once
    const warned = useRef(new Set<string>());
    // the chip being edited (its place in the box) and its text; the ref also stops a second finish
    const [editing, setEditing] = useState<null | number>(null);
    const [draft, setDraft] = useState('');
    const editingRef = useRef<null | number>(null);

    // an empty box (after Download, or every chip taken away) warns again about a My Mix link pasted anew
    useEffect(() => {
        if (chips.length === 0 && rest === '') warned.current.clear();
    }, [chips.length, rest]);

    // the box was emptied while a chip was being edited (Download): there is nothing left to edit
    useEffect(() => {
        if (editing !== null && editing >= chips.length) {
            editingRef.current = null;
            setEditing(null);
        }
    }, [chips.length, editing]);

    // a My Mix link is built for the signed-in account: only its video (if any) becomes a chip
    const warnPersonalMixes = (links: string[]) => {
        const fresh = links.filter((link) => !warned.current.has(link));
        if (!fresh.length) return;
        fresh.forEach((link) => warned.current.add(link));
        toast.hide(PERSONAL_MIX_TOAST);
        toast.warn({
            id: PERSONAL_MIX_TOAST,
            message: t('mubox.downloader.check.personalMix'),
        });
    };

    const handleChange = (text: string, finished = false) => {
        const next = split(text, finished || pasted.current, chips);
        pasted.current = false;
        warnPersonalMixes(next.personalMixes);
        update(next.chips, next.rest);
    };

    const startEdit = (index: number) => {
        editingRef.current = index;
        setEditing(index);
        setDraft(chipText(chips[index]));
    };

    /**
     * Enter or leaving the text: chips of it in the edited chip's place (none when it was emptied). Escape: the chip
     * as it was. Leaving the text (a click elsewhere) leaves the focus where it went.
     */
    const finishEdit = (keep: boolean, refocus = true) => {
        const index = editingRef.current;
        if (index === null) return;
        editingRef.current = null;
        setEditing(null);
        if (keep) {
            const words = draft.split(/\s+/).filter(Boolean);
            const others = chips.filter((_, i) => i !== index);
            const made: LinkChip[] = [];
            for (const word of words) {
                const link = toChip(word);
                if (!link) made.push({ invalid: true, text: word });
                else if (![...others, ...made].some((chip) => sameLink(chip, link))) {
                    // the same link again keeps its From and Max
                    const before = chips[index];
                    made.push(
                        !isInvalidChip(before) && sameLink(before, link)
                            ? { ...link, limit: before.limit, start: before.start }
                            : link,
                    );
                }
            }
            warnPersonalMixes(words.filter(isPersonalMix));
            update([...chips.slice(0, index), ...made, ...chips.slice(index + 1)], rest);
        }
        if (refocus) input.current?.focus();
    };

    const handleEditKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            finishEdit(true);
        }
        if (event.key === 'Escape') {
            event.preventDefault();
            finishEdit(false);
        }
    };

    // a list's From or Max, changed in its chip: kept with the link (Check reads that part of it)
    const setRange = (index: number, change: { limit?: number; start?: number }) =>
        update(
            chips.map((chip, i) =>
                i === index && !isInvalidChip(chip) ? { ...chip, ...change } : chip,
            ),
            rest,
        );

    const remove = (link: LinkChip) => {
        update(
            chips.filter((chip) => chip !== link),
            rest,
        );
        input.current?.focus();
    };

    const focusTyping = (event: MouseEvent<HTMLDivElement>) => {
        if (event.target === event.currentTarget) input.current?.focus();
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            if (event.ctrlKey || event.metaKey) onCheck();
            else handleChange(event.currentTarget.value, true);
        }
        // Backspace in an empty box takes the last chip away
        if (event.key === 'Backspace' && !event.currentTarget.value && chips.length) {
            remove(chips[chips.length - 1]);
        }
    };

    return (
        <section className={styles.composer} data-tour="downloader-links">
            {/* a click anywhere in the box, between chips too, goes on typing */}
            <div className={styles.composerBox} onClick={focusTyping}>
                <div className={styles.linkBox} onClick={focusTyping}>
                    {chips.map((chip, index) =>
                        index === editing ? (
                            <input
                                aria-label={t('mubox.downloader.check.editLink')}
                                autoFocus
                                className={styles.linkChipEdit}
                                key="editing"
                                onBlur={() => finishEdit(true, false)}
                                onChange={(event) => setDraft(event.currentTarget.value)}
                                onKeyDown={handleEditKeyDown}
                                value={draft}
                            />
                        ) : (
                            <Pill
                                className={styles.linkChip}
                                data-invalid={isInvalidChip(chip) || undefined}
                                key={
                                    isInvalidChip(chip)
                                        ? `invalid:${index}`
                                        : `${chip.kind}:${chip.id}`
                                }
                                onDoubleClick={() => startEdit(index)}
                                onRemove={() => remove(chip)}
                                radius="sm"
                                removeButtonProps={{
                                    'aria-label': t('mubox.downloader.check.removeLink'),
                                }}
                                title={
                                    isInvalidChip(chip)
                                        ? t('mubox.downloader.check.invalidLink')
                                        : `${chip.url}\n${t('mubox.downloader.check.editHint')}`
                                }
                                withRemoveButton
                            >
                                {/* where it is from and what it is, a thin line, then its id */}
                                <span className={styles.linkChipKind}>
                                    <Icon
                                        color={isInvalidChip(chip) ? 'error' : undefined}
                                        icon={iconOf(chip)}
                                        size="sm"
                                    />
                                    {t(`mubox.downloader.check.kind.${kindOf(chip)}`)}
                                </span>
                                <span className={styles.linkChipId}>
                                    {isInvalidChip(chip) ? chip.text : chip.id}
                                </span>
                                <ChipRange
                                    chip={chip}
                                    onChange={(change) => setRange(index, change)}
                                />
                            </Pill>
                        ),
                    )}
                    <input
                        aria-label={t('mubox.downloader.check.label')}
                        className={styles.linkInput}
                        onBlur={(event) => handleChange(event.currentTarget.value, true)}
                        onChange={(event) => handleChange(event.currentTarget.value)}
                        onKeyDown={handleKeyDown}
                        onPaste={() => {
                            pasted.current = true;
                        }}
                        placeholder={chips.length ? '' : t('mubox.downloader.check.placeholder')}
                        ref={input}
                        value={rest}
                    />
                </div>
                {/* the buttons sit in the box, at its bottom right: one block with it */}
                <div className={styles.composerButtons}>
                    {addFiles && (
                        <Button
                            aria-label={t('mubox.addFiles.hint')}
                            className={styles.button}
                            loading={addFiles.isAdding}
                            onClick={addFiles.onAdd}
                            tooltip={{ label: t('mubox.addFiles.hint') }}
                            variant="default"
                        >
                            <Icon icon="paperclip" />
                        </Button>
                    )}
                    <Button
                        aria-label={t('mubox.downloader.check.button')}
                        className={styles.button}
                        disabled={!value.trim()}
                        loading={isChecking}
                        onClick={onCheck}
                        tooltip={{ label: t('mubox.downloader.check.button') }}
                        variant="filled"
                    >
                        <Icon icon="search" />
                    </Button>
                </div>
            </div>
        </section>
    );
};
