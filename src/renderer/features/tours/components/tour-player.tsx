import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './tour-player.module.css';

import '/@/renderer/features/mubox/i18n/register';
import { useTourActions, useTourStore } from '/@/renderer/features/tours/store/tour.store';
import {
    isFirstStep,
    isLastStep,
    showSample,
    stepPosition,
    tourKeyAction,
    waitForTarget,
} from '/@/renderer/features/tours/tour-logic';
import { getTour } from '/@/renderer/features/tours/tour-registry';
import { Button } from '/@/shared/components/button/button';
import { Group } from '/@/shared/components/group/group';
import { Icon } from '/@/shared/components/icon/icon';
import { Popover } from '/@/shared/components/popover/popover';
import { Portal } from '/@/shared/components/portal/portal';
import { Stack } from '/@/shared/components/stack/stack';
import { Text } from '/@/shared/components/text/text';

const HIGHLIGHT_PADDING = 4;

interface Rect {
    height: number;
    left: number;
    top: number;
    width: number;
}

const query = (selector: string) => document.querySelector<HTMLElement>(selector);

export const TourPlayer = () => {
    const { t } = useTranslation();
    const run = useTourStore((state) => state.run);
    const actions = useTourActions();
    const tour = run ? getTour(run.tourId) : undefined;
    const step = run && tour ? tour.steps[run.index] : undefined;
    const [target, setTarget] = useState<HTMLElement | null>(null);
    const [rect, setRect] = useState<null | Rect>(null);
    const [lookup, setLookup] = useState(0);

    useEffect(() => {
        setTarget(null);
        if (!step) return;
        let cancelled = false;
        waitForTarget(step, query, { isCancelled: () => cancelled }).then((element) => {
            if (cancelled) return;
            if (!element) {
                actions.targetMissing();
                return;
            }
            element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            setTarget(element);
        });
        return () => {
            cancelled = true;
        };
    }, [actions, step, lookup]);

    useEffect(() => {
        setRect(null);
        if (!target) return;
        let frame = 0;
        let last = '';
        const track = () => {
            // the screen re-rendered the element: find it again
            if (!target.isConnected) {
                setLookup((value) => value + 1);
                return;
            }
            const box = target.getBoundingClientRect();
            const key = `${box.top}|${box.left}|${box.width}|${box.height}`;
            if (key !== last) {
                last = key;
                setRect({ height: box.height, left: box.left, top: box.top, width: box.width });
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
            actions[action]();
        };
        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [actions, run]);

    if (!run || !tour || !step) return null;

    const count = tour.steps.length;
    const { position, total } = stepPosition(run, count);
    const last = isLastStep(run, count);
    const sample = step.sample && showSample(step, (selector) => Boolean(query(selector)));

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
                                <Text isMuted size="sm">
                                    {t(step.bodyKey)}
                                </Text>
                            </Stack>
                            {sample && step.sample && (
                                <Stack className={styles.sample} gap="xs">
                                    <Text isMuted size="xs">
                                        {t('mubox.tours.sample.label')}
                                    </Text>
                                    {step.sample.items.map((item) => (
                                        <Group gap="sm" key={item.titleKey} wrap="nowrap">
                                            <Icon icon={step.sample!.icon} />
                                            <Stack gap={0}>
                                                <Text size="sm">{t(item.titleKey)}</Text>
                                                <Text isMuted size="xs">
                                                    {t(item.subtitleKey)}
                                                </Text>
                                            </Stack>
                                        </Group>
                                    ))}
                                </Stack>
                            )}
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
                                        onClick={actions.back}
                                        variant="default"
                                    >
                                        {t('mubox.tours.back')}
                                    </Button>
                                    <Button onClick={actions.next} variant="filled">
                                        {t(last ? 'mubox.tours.done' : 'mubox.tours.next')}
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
