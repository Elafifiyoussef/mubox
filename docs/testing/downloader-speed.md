# Timing the Downloader and the right panel

How to measure, in the running app, how fast Recently downloaded opens and how smooth the page stays while the right panel (Now playing) opens or its closed strip is hovered. Run each measurement before and after a change, on the same library, three times, and compare the middle result.

Open the developer tools with Ctrl+Shift+I, then the Console tab. Paste a snippet, press Enter, then do the step it names. Nothing is changed by these snippets; they only read times.

## 1. Opening Recently downloaded

Start on the Downloader with Activity shown, in the grid view, with at least 50 songs downloaded.

```js
(async () => {
    const tab = [...document.querySelectorAll('label')].find(
        (label) => label.textContent.trim() === 'Recently downloaded',
    );
    if (!tab) return console.log('No "Recently downloaded" tab on this page');
    const start = performance.now();
    tab.click();
    // two frames: the tab and its toolbar are on screen
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const shown = performance.now() - start;
    const wait = (test) =>
        new Promise((done) => {
            const check = () => (test() ? done() : setTimeout(check, 16));
            check();
        });
    await wait(() => document.querySelector('img[data-shown]'));
    const firstCover = performance.now() - start;
    console.log(`tab on screen: ${shown.toFixed(0)} ms, first cover: ${firstCover.toFixed(0)} ms`);
})();
```

What to expect: the tab on screen well under 100 ms; the covers fade in one by one after it.

## 2. Smoothness while something moves

Paste this, then within three seconds do one of the steps below. It records three seconds of frames.

```js
(() => {
    const frames = [];
    let last = performance.now();
    const tick = (now) => {
        frames.push(now - last);
        last = now;
        if (frames.length < 180) return requestAnimationFrame(tick);
        const sorted = [...frames].sort((a, b) => a - b);
        const at = (share) => sorted[Math.floor(share * (sorted.length - 1))].toFixed(1);
        console.log(
            `frames: ${frames.length}, median ${at(0.5)} ms, 95% ${at(0.95)} ms, worst ${at(1)} ms, ` +
                `slower than 20 ms: ${frames.filter((frame) => frame > 20).length}`,
        );
    };
    requestAnimationFrame(tick);
})();
```

Steps to time, each on the Downloader in the grid view with a full screen of cards:

- **Hovering the closed right strip:** move the pointer onto the thin strip at the right edge and off again a few times. The strip keeps its width now, so the cards should not move at all.
- **Opening the right panel:** click the strip (or the Now playing button). The page takes its new width once and the panel slides in over it.
- **Scrolling:** scroll the cards from top to bottom.

A smooth result has a median near 16.7 ms (60 frames a second) and few frames slower than 20 ms. Note the numbers for each step, before and after.

## 3. Only the cards near the view are drawn

In the Console, with Recently downloaded in the grid view and many songs:

```js
console.log(
    `songs: ${document.querySelectorAll('li[class*="downloader-module-cell"]').length}, ` +
        `drawn cards: ${document.querySelectorAll('li[class*="downloader-module-cell"] > div:not([aria-hidden])').length}`,
);
```

The drawn cards should be about the cards on screen plus a few rows above and below, not every song.
