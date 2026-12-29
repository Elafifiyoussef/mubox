import { useCallback } from 'react';

/**
 * A ref for the element right inside a scroll area: when its content gets shorter, the scroll moves back to
 * the content's end. The scrollbar is drawn inside the scrolled element and moves with it, so it keeps the
 * old height and the browser doesn't do this by itself: an empty space would stay under the content.
 */
export const useScrollFit = () =>
    useCallback((root: HTMLDivElement | null) => {
        const scroller = root?.parentElement;
        if (!root || !scroller) return undefined;

        const fit = () => {
            const content = root.lastElementChild;
            if (!content) return;
            const end = content.getBoundingClientRect().bottom;
            const past = scroller.getBoundingClientRect().bottom - end;
            if (past > 1 && scroller.scrollTop > 0) scroller.scrollTop -= past;
        };

        const sizes = new ResizeObserver(fit);
        const observe = () => {
            sizes.disconnect();
            for (const child of root.children) sizes.observe(child);
        };
        // the spinner gives way to the list: the new element is watched from then on
        const children = new MutationObserver(observe);
        children.observe(root, { childList: true });
        observe();

        return () => {
            children.disconnect();
            sizes.disconnect();
        };
    }, []);
