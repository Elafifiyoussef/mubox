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
    addFiles?: { isAdding: boolean; onAdd: () => void };
    isChecking: boolean;
    onCheck: () => void;
}

const PERSONAL_MIX_TOAST = 'personal-mix-toast';

const ERROR_SHOWN_MS = 6000;

const sameLink = (chip: LinkChip, link: ParsedLink) =>
    !isInvalidChip(chip) && chip.kind === link.kind && chip.id === link.id;

const toChip = (word: string): null | ParsedLink => {
    const link = parseLink(word);
    return link && fromYoutubeMusic(word) ? { ...link, music: true } : link;
};

/**
 * Enter or blur keeps a whole number from `min`, capped at `max`; anything else, or Escape, reverts. Its clicks stay
 * its own, so a double-click doesn't edit the link.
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
            style={{ width: `${Math.max(draft.length, 1)}ch` }}
            title={label}
            value={draft}
        />
    );
};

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

const chipText = (chip: LinkChip) => (isInvalidChip(chip) ? chip.text : chip.url);

/** The last word isn't finished until a space or Enter follows it; a paste counts as finished. */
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
    const rest = [...left, last].filter(Boolean).join(' ') + (left.length && !last ? ' ' : '');
    return { chips, personalMixes, rest };
};

/** Album links (OLAK5uy_, MPREb_) are playlists to mubox but albums to the user. */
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

const iconOf = (chip: LinkChip): AppIconSelection => {
    if (isInvalidChip(chip)) return 'warn';
    if (chip.kind === 'spotify') return 'brandSpotify';
    return chip.music ? 'brandYouTubeMusic' : 'brandYouTube';
};

export const LinkComposer = ({ addFiles, isChecking, onCheck }: LinkComposerProps) => {
    const { t } = useTranslation();
    const chips = useDownloaderStore((state) => state.chips);
    const rest = useDownloaderStore((state) => state.rest);
    const update = useDownloaderStore((state) => state.setLinks);
    const linkErrors = useDownloaderStore((state) => state.linkErrors);
    const setLinkErrors = useDownloaderStore((state) => state.setLinkErrors);
    const value = linksText(chips, rest);
    const pasted = useRef(false);
    const input = useRef<HTMLInputElement>(null);
    // My Mix links already warned about, so a link left in the box warns once.
    const warned = useRef(new Set<string>());
    // The ref also stops a second finish.
    const [editing, setEditing] = useState<null | number>(null);
    const [draft, setDraft] = useState('');
    const editingRef = useRef<null | number>(null);

    useEffect(() => {
        if (Object.keys(linkErrors).length === 0) return undefined;
        const timer = window.setTimeout(() => setLinkErrors({}), ERROR_SHOWN_MS);
        return () => window.clearTimeout(timer);
    }, [linkErrors, setLinkErrors]);
    useEffect(() => {
        if (chips.length === 0 && rest === '') warned.current.clear();
    }, [chips.length, rest]);

    // The box was emptied while a chip was being edited (Download).
    useEffect(() => {
        if (editing !== null && editing >= chips.length) {
            editingRef.current = null;
            setEditing(null);
        }
    }, [chips.length, editing]);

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

    /** Blur leaves the focus where it went. */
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
                    // The same link again keeps its From and Max.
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
        if (event.key === 'Backspace' && !event.currentTarget.value && chips.length) {
            remove(chips[chips.length - 1]);
        }
    };

    return (
        <section className={styles.composer} data-tour="downloader-links">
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
                                data-failed={
                                    (!isInvalidChip(chip) && Boolean(linkErrors[chip.url])) ||
                                    undefined
                                }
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
                                        : linkErrors[chip.url] ||
                                          `${chip.url}\n${t('mubox.downloader.check.editHint')}`
                                }
                                withRemoveButton
                            >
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
