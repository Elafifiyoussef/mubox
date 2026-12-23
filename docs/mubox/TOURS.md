# Tours

Tours walk people through mubox one screen at a time. They are data: the engine in
`src/renderer/features/tours/` plays any tour, so a new feature only adds a tour file.

## Adding a tour for a new screen

1. Put a stable anchor on each element the tour points at:

    ```tsx
    <div data-tour="downloader-link-box">...</div>
    ```

    Anchors are separate from class names, so restyling a screen does not break its tour.

2. Add `src/renderer/features/tours/tours/<screen>.tour.ts`:

    ```ts
    import type { Tour } from '../tour-types';

    export const downloaderTour: Tour = {
        id: 'downloader',
        kind: 'feature',
        screen: '/mubox/download',
        steps: [
            {
                bodyKey: 'mubox.tours.downloader.steps.linkBox.body',
                id: 'linkBox',
                placement: 'bottom',
                target: ['downloader-link-box'],
                titleKey: 'mubox.tours.downloader.steps.linkBox.title',
            },
        ],
        titleKey: 'mubox.tours.downloader.title',
        version: 1,
    };
    ```

    - `target` lists anchors in order; the first one on screen is highlighted. If none shows up
      within 1.5 seconds the step is left out and the tour carries on.
    - `placement` is where the bubble sits: `top`, `right`, `bottom` or `left`.
    - `sample` (optional) shows example items in the bubble so the step makes sense on an empty
      library. Give it a `filledSelector` (for example `[data-tour-filled="downloads"]`) and put that
      attribute on the screen when it has real content: the example then hides.
    - Keep a tour to 7 steps or fewer.

3. Add the English text under `tours` in `src/renderer/features/mubox/i18n/en.ts`.

4. Register the tour in `tour-registry.ts` (that also adds it to Help > Tours).

5. Start it on the screen's first visit:

    ```tsx
    useFeatureTour('downloader');
    ```

    The screen can show its own sample items while its tour runs with `useTourSample('downloader')`.

6. Run `pnpm test:tours`. It checks that every anchor, sample mark and text key exists.

## Changing a tour

Raise `version` when the steps change enough that people should see the tour again: it is then
offered (first-launch) or started (feature) once more, and loses its tick in Help > Tours.

## How it behaves

- The first-launch tour (`kind: 'first-launch'`, only one) is offered by a popup with Start and
  Not now, once. Feature tours start by themselves on the first visit to their screen, never while
  another tour runs.
- Every step has Back, Next (Done on the last step), Skip tour and a step counter. Keyboard: Right
  or Enter for next, Left for back, Esc to skip.
- Progress (started, finished, skipped or dismissed, last step, version) is saved per tour in the
  `store_mubox_tours` entry of local storage.
- Help > Tours in the app menu replays any tour; Restart all tours forgets every tour and offers
  the first-launch popup again.
- Settings > General > Tours > Offer tours automatically turns off the popup and the feature tours
  starting by themselves. Replaying from Help still works.
