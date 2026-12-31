import { closeAllModals } from '@mantine/modals';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import styles from './tour-player.module.css';

import '/@/renderer/features/mubox/i18n/register';
import { openSettingsModal } from '/@/renderer/features/settings/utils/open-settings-modal';
import { useTourActions, useTourStore } from '/@/renderer/features/tours/store/tour.store';
import {
    isFirstStep,
    isLastStep,
    Rect,
    stepPosition,
    targetWait,
    tourKeyAction,
    visiblePart,
    waitForTarget,
} from '/@/renderer/features/tours/tour-logic';
import { getTour } from '/@/renderer/features/tours/tour-registry';
import { TourStep } from '/@/renderer/features/tours/tour-types';
import { useSettingsStore } from '/@/renderer/store/settings.store';
import { Button } from '/@/shared/components/button/button';
import { Group } from '/@/shared/components/group/group';
import { Popover } from '/@/shared/components/popover/popover';
import { Portal } from '/@/shared/components/portal/portal';
import { Stack } from '/@/shared/components/stack/stack';
import { Text } from '/@/shared/components/text/text';

const HIGHLIGHT_PADDING = 4;

/** The tags a step's text may use: <b> names a thing, <c> is what to press, <i> is a side note. */
const TEXT_TAGS = {
    b: <strong className={styles.name} />,
    c: <strong className={styles.action} />,
    i: <em />,
};

type TourActions = ReturnType<typeof useTourActions>;

/** Settings on the General tab, where the keys a tour points at are. */
const showSettings = () => {
    useSettingsStore.getState().actions.setSettings({ tab: 'general' });
    openSettingsModal();
};

const goNext = (step: TourStep | undefined, actions: TourActions) => {
    if (step?.opensSettings) showSettings();
    actions.next();
};

/** `before` is the step Back goes to: what it opened closes again. */
const goBack = (before: TourStep | undefined, actions: TourActions) => {
    if (before?.opensSettings) closeAllModals();
    actions.back();
};

const query = (selector: string) => document.querySelector<HTMLElement>(selector);

const toRect = (element: HTMLElement): Rect => {
    const { height, left, top, width } = element.getBoundingClientRect();
    return { height, left, top, width };
};

/** The lists an element scrolls in: what sticks out of them is not on screen. */
const listsAround = (element: HTMLElement) => {
    const lists: HTMLElement[] = [];
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(parent).overflowY)) lists.push(parent);
    }
    return lists;
};

export const TourPlayer = () => {
    const { t } = useTranslation();
    const run = useTourStore((state) => state.run);
    const actions = useTourActions();
    const tour = run ? getTour(run.tourId) : undefined;
    const step = run && tour ? tour.steps[run.index] : undefined;
    const timeout = run && tour ? targetWait(tour, run.index) : undefined;
    const [target, setTarget] = useState<HTMLElement | null>(null);
    const [rect, setRect] = useState<null | Rect>(null);
    const [lookup, setLookup] = useState(0);
    const before = run && tour ? tour.steps[run.index - 1] : undefined;

    useEffect(() => {
        setTarget(null);
        if (!step) return;
        let cancelled = false;
        waitForTarget(step, query, { isCancelled: () => cancelled, timeout }).then((element) => {
            if (cancelled) return;
            if (!element) {
                actions.targetMissing();
                return;
            }
            setTarget(element);
        });
        return () => {
            cancelled = true;
        };
    }, [actions, step, lookup, timeout]);

    useEffect(() => {
        setRect(null);
        if (!target) return;
        let frame = 0;
        let last = '';
        const lists = listsAround(target);
        const track = () => {
            // the screen re-rendered the element: find it again
            if (!target.isConnected) {
                setLookup((value) => value + 1);
                return;
            }
            const box = toRect(target);
            const shown = visiblePart(box, lists.map(toRect));
            const key = [box, shown].map((r) => [r.top, r.left, r.width, r.height]).join('|');
            if (key !== last) {
                // again when the layout around it moved; the start of what is taller than its list
                target.scrollIntoView({
                    block: last && shown.height < box.height ? 'start' : 'nearest',
                    inline: 'nearest',
                });
                last = key;
                setRect(shown);
            }
            frame = requestAnimationFrame(track);
        };
        track();
        return () => cancelAnimationFrame(frame);
    }, [target]);

    useEffect(() => {
        if (!run) return;
        const onKeyDown = (event: KeyboardEvent) => {
            const action = tourKeyAction(event.key);
            if (!action) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (action === 'next') goNext(step, actions);
            else if (action === 'back') goBack(before, actions);
            else actions.skip();
        };
        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [actions, before, run, step]);

    if (!run || !tour || !step) return null;

    const count = tour.steps.length;
    const { position, total } = stepPosition(run, count);
    const last = isLastStep(run, count);

    return (
        <Portal>
            <div
                className={clsx(styles.overlay, { [styles.dim]: !rect })}
                data-testid="tour-overlay"
                onClick={(event) => event.stopPropagation()}
            />
            {rect && (
                <Popover
                    closeOnClickOutside={false}
                    closeOnEscape={false}
                    key={`${run.tourId}-${run.index}`}
                    opened
                    position={step.placement}
                    // picks its side again when the target moves, as a list in Settings scrolling to it does
                    preventPositionChangeWhenVisible={false}
                    trapFocus={false}
                    width={340}
                >
                    <Popover.Target>
                        <div
                            className={styles.highlight}
                            style={{
                                height: rect.height + HIGHLIGHT_PADDING * 2,
                                left: rect.left - HIGHLIGHT_PADDING,
                                top: rect.top - HIGHLIGHT_PADDING,
                                width: rect.width + HIGHLIGHT_PADDING * 2,
                            }}
                        />
                    </Popover.Target>
                    <Popover.Dropdown>
                        <Stack gap="md">
                            <Stack gap="xs">
                                <Text fw={600}>{t(step.titleKey)}</Text>
                                <Text className={styles.body} isMuted size="sm">
                                    <Trans components={TEXT_TAGS} i18nKey={step.bodyKey} />
                                </Text>
                            </Stack>
                            <Group justify="space-between" wrap="nowrap">
                                <Text isMuted size="xs">
                                    {t('mubox.tours.counter', { position, total })}
                                </Text>
                                <Group gap="xs" wrap="nowrap">
                                    <Button onClick={actions.skip} variant="subtle">
                                        {t('mubox.tours.skip')}
                                    </Button>
                                    <Button
                                        disabled={isFirstStep(run, count)}
                                        onClick={() => goBack(before, actions)}
                                        variant="default"
                                    >
                                        {t('mubox.tours.back')}
                                    </Button>
                                    <Button onClick={() => goNext(step, actions)} variant="filled">
                                        {t(
                                            step.nextKey ??
                                                (last ? 'mubox.tours.done' : 'mubox.tours.next'),
                                        )}
                                    </Button>
                                </Group>
                            </Group>
                        </Stack>
                    </Popover.Dropdown>
                </Popover>
            )}
        </Portal>
    );
};
