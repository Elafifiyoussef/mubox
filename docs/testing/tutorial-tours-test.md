# Tutorial tours: full manual test

Branch `feat/tutorial-tours`. Covers the tour engine, the first-launch navigation tour, its popup,
Help > Tours, Restart all tours and the "Offer tours automatically" setting. Nothing here touches
library files.

Write down every step that does not match "Expect", with what you saw (a screenshot helps).

## 0. Setup

1. In `C:\Users\Phos10\Projects\feishin-mubox`: `git fetch`, `git checkout feat/tutorial-tours`,
   `git pull`, `pnpm install`.
2. Run `pnpm test:tours`. Expect: 50 tests, all pass.
3. Run `pnpm dev` and sign in if asked.
4. Start from a clean tour state: open DevTools (Ctrl+Shift+I), Console, run
   `localStorage.removeItem('store_mubox_tours')`, close DevTools, press Ctrl+R. (This keeps the
   saved app version, so no release notes show. Section 11 covers the release notes.)

## 1. First-launch popup

5. Wait about three seconds after the window draws. Expect: a popup titled "Welcome to mubox" with the text
   "Take a short tour of where everything is in mubox? It takes about a minute." and two buttons,
   Not now (left, default look) and Start (right, filled). It looks like the app's other confirm
   popups (for example Empty trash).
6. Press Not now. Expect: the popup closes and no tour starts.
7. Press Ctrl+R. Expect: no popup.
8. Quit the app and run `pnpm dev` again. Expect: no popup.
9. Reset (step 4). Expect: the popup again. Close it with its X. Expect: no tour; Ctrl+R shows no
   popup (closing counts as Not now).
10. Reset (step 4). In the popup press Start. Expect: the popup closes and the tour starts on step 1.
11. Press Esc to leave the tour, then Ctrl+R. Expect: no popup.

## 2. The navigation tour, step by step

Reset (step 4) and press Start. Keep the sidebar expanded and playlists shown in the sidebar. For each step check: the window is dimmed except a highlighted box with a coloured
outline around the target; the bubble sits next to it and is fully on screen; title and text match;
the counter reads "N of 7".

12. Step 1 "Your library": the My library group in the sidebar. Back is greyed out. The text ends
    with "Pick one to open it." and, on its own new line, "You can hide or reorder these in
    Settings > General > Sidebar configuration." Check that Settings > General has a Sidebar
    section with "Sidebar configuration" in it.
13. Step 2 "Add music": the whole Library tools group, with both Downloader and Trash inside the
    outline. Text mentions the Downloader and Trash.
14. Step 3 "Playlists": the Playlists group. Text: "Your playlists live here. You can add a new one
    with the + button." No Example box.
15. Step 4 "Moving around": the back and forward buttons at the top left. The outline fits just
    those two buttons, not the empty top bar next to them.
16. Step 5 "Home and search": the Home button and the search box in the middle of the top bar.
17. Step 6 "The player bar": the whole player bar at the bottom. No Example box.
18. Step 7 "The app menu": the menu button at the top right. The Next button reads Done.
19. Press Done. Expect: the dim and bubble go away and the app works normally.
20. Check that no step talks about how to use the Downloader or Library Health beyond saying where
    they are.

## 3. Buttons

21. Help > Tours > Getting around mubox (see section 6). Press Next three times, then Back once.
    Expect: step 3 of 7, Playlists.
22. Press Skip tour. Expect: the tour closes at once.
23. Start it again and press Skip tour on step 1, then again on step 7. Expect: it closes each time.
24. While a step shows, click on the dimmed area and on the highlighted element. Expect: nothing
    happens behind the tour (no page opens, no menu).

## 4. Keyboard

25. Start the tour. Right arrow: next step. Enter: next step. Left arrow: back. On step 1, Left
    arrow: stays on step 1.
26. Esc: the tour closes.
27. Start again, go to step 7, press Enter. Expect: the tour finishes (same as Done).
28. Play a song, then start the tour. Press the arrows and Enter. Expect: only the tour reacts (the
    player does not seek or skip, nothing else opens).

## 5. No example boxes

29. With no playlists, start the tour and go to step 3. Expect: no Example box. Then create a
    playlist (any name), start again and go to step 3. Expect: still no Example box.
30. With nothing playing, go to step 6. Expect: no Example box. Play any song, start again and go
    to step 6. Expect: still no Example box.
31. Delete the test playlist if you like and stop playback.

## 6. Help menu

32. Open the app menu (top right). Expect: a Help entry with a help icon and an arrow, between the
    update entry and View release notes, spaced like the other entries.
33. Hover Help. Expect: a submenu built like the music-folder submenu, with a "Tours" label, the
    entry "Getting around mubox", a divider and "Restart all tours".
34. After finishing the tour (section 2), the entry shows a tick. After skipping it, it shows a play
    icon and no tick.
35. Click "Getting around mubox" after finishing it. Expect: the tour starts again from step 1.
36. Click "Restart all tours". Expect: the menu closes and within a second the welcome popup shows.
    Press Start: the tour runs from step 1. The Help entry has no tick until you finish again.

## 7. The setting

37. Settings > General. Expect: a "Tours" section with the switch "Offer tours automatically" (on)
    and its description, laid out like the other settings rows.
38. Turn it off. Reset with the DevTools line (step 4), not Restart all. Expect: no popup.
39. With it off, Help > Tours > Getting around mubox still starts the tour.
40. With it off, Restart all tours still shows the popup (asking for it counts).
41. Turn it back on, close and reopen Settings. Expect: still on. Quit and run `pnpm dev`: still on.

## 8. Targets that are missing or move

42. Collapse the sidebar (drag its edge to the left). Start the tour. Expect: step 1 highlights the
    whole collapsed sidebar, step 2 also highlights the whole
    collapsed sidebar (the Library tools group does not exist there), step 3 (Playlists) is left out
    after about a second and the counter drops to "of 6". No error, no stuck dim.
43. Expand the sidebar. In Settings > General > Sidebar turn off "Sidebar playlist list". Start the
    tour. Expect: the Playlists step is left out. Turn the setting back on.
44. Collapse the sidebar again, start the tour and go to step 4 (Moving around). Press Back.
    Expect: step 2 (the whole collapsed sidebar), jumping over the missing Playlists step. Expand the
    sidebar again.
45. During a step, resize the window and maximise it. Expect: the highlight and bubble follow the
    element.
46. Switch the theme to a light one and a dark one (Settings > General > Theme) and run a few steps.
    Expect: text is readable and the outline uses the theme's main colour.

## 9. Progress is saved

47. Reset (step 4), Start, go to step 3, quit the app with the window close button. Run `pnpm dev`.
    Expect: no popup (the tour was started), no tick in Help.
48. In DevTools Console run `JSON.parse(localStorage.getItem('store_mubox_tours'))`. Expect:
    `state.progress.navigation` with `status`, `lastStep` and `version: 1`, and `state.autoOffer`.

## 10. Nothing else broke

49. Sidebar links, the Downloader and Trash entries, back/forward, Home, search, the player bar and
    every other app-menu entry work as before when no tour is running.
50. Open the app menu's music-folder submenu (if shown) and Settings: unchanged.

## 11. Release notes and the welcome popup

The release notes popup and the welcome popup must never be open together. On an update the
release notes come first and the welcome popup follows once they are closed. Keep DevTools open
for the network steps (throttling only applies while DevTools is open).

51. Update: in the Console run
    `localStorage.removeItem('store_mubox_tours'); localStorage.setItem('version', '"1.2.0"')`
    and press Ctrl+R. Expect: after about two seconds the release notes ("New version...") open
    alone. No welcome popup behind or over them.
52. Press Dismiss. Expect: the release notes close and the welcome popup opens about a second
    later. Press Not now.
53. Repeat 51, and this time close the release notes with their X. Expect: the welcome popup still
    opens after them. Press Start: the tour runs and the release notes do not come back.
54. Press Ctrl+R. Expect: neither popup (the version is seen and the tour was started).
55. Slow request: repeat the localStorage line from 51. In DevTools Network, open the throttling
    list (No throttling) > Add, make a profile with 3000 ms latency, select it, press Ctrl+R.
    Expect: the release notes open alone after about five seconds; after Dismiss the welcome
    popup follows. Never both at once.
56. Too slow: make a profile with 7000 ms latency, repeat the localStorage line, select the
    profile, press Ctrl+R. Expect: no release notes this launch; the welcome popup opens after about
    eight seconds and the release notes never open late over it or over the tour. Press Not now
    and set throttling back to No throttling. Press Ctrl+R. Expect: the release notes show this time
    (the slow launch did not mark the version as seen); Dismiss them.
57. Offline: repeat the localStorage line, set throttling to Offline, press Ctrl+R. Expect: no
    release notes, and the welcome popup still opens after about three seconds. Set throttling
    back to No throttling.
58. Version already seen: run `localStorage.removeItem('store_mubox_tours')` only and press Ctrl+R.
    Expect: no release notes, the welcome popup after about three seconds.
59. New install: run `localStorage.removeItem('store_mubox_tours'); localStorage.removeItem('version')`
    and press Ctrl+R. Expect: no release notes, only the welcome popup. Then run
    `localStorage.getItem('version')` in the Console: it shows the current version in quotes.
60. Restart all tours from Help while nothing else is open. Expect: the welcome popup within about a
    second, no release notes.
61. App menu > View release notes: open it and press Dismiss, then open it again and close it with
    the X. Expect: it closes each time and nothing else opens or closes with it.

## Report

List the step numbers that failed with what you saw, then "All other steps passed".
