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
    - `opensSettings` makes Next open Settings for the steps after it (Back closes it), and `nextKey`
      gives that button its own label.
    - Keep a tour to 9 steps or fewer.

3. Add the English text under `tours` in `src/renderer/features/mubox/i18n/en.ts`. A `\n` in a
   step's text starts a new line in the bubble, and `\n\n` leaves a space. Three tags add emphasis:
   `<b>` for the name of a thing, `<c>` (in the accent color) for what to press, and `<i>` for a side
   note. Tags don't nest.

4. Register the tour in `tour-registry.ts` (that also adds it to Help > Tours).

5. Start it on the screen's first visit:

    ```tsx
    useFeatureTour('downloader');
    ```

    Pass `false` as the second argument while the screen has nothing to show this user (Library Health for
    someone who is no admin). Leaving the screen ends its tour.

    A screen that can be empty shows sample items while its tour runs, so every step has something to point
    at: `useTourSample('downloader')` says whether it runs, `useTourStep('health')` which step it is on
    (Library Health opens History and Locked for theirs). The samples are answered in
    `health/samples/sample-api.ts` for reading only, and the screen reads its lists again when the tour
    starts and ends. Say in the text that the songs are examples.

6. Run `pnpm test:tours`. It checks that every anchor and text key exists.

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
- Help > Tours in the app menu replays any tour, and opens its screen first. Tours of screens the user may
  not open are not listed; Restart all tours forgets every tour and offers
  the first-launch popup again.
- Settings > General > Tours > Offer tours automatically turns off the popup and the feature tours
  starting by themselves. Replaying from Help still works.
