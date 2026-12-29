# Library Health sample mode

Library Health filled with made-up songs in every state, to look at each screen with real-looking values (Japanese names, romaji, voice synth singers, very long titles) without a run. The screens are the real ones; only the data is made up. Nothing is sent to the backend while it is on: a button answers as if it worked, and the lists come back as they were.

## Turning it on and off

It starts off. In `pnpm dev`, Settings > General > Library cleanup > **Sample data** switches it on and off (a built app has no such switch); **Turn off** in the bar above the Library Health tabs switches it off. `VITE_MUBOX_SAMPLES=true pnpm dev` keeps it on whatever the switch says.

Library Health then shows a bar above its tabs with a **State** list and **Turn off**.

## States

| State | What it shows |
| --- | --- |
| Run finished | Every tab full, the run's circle and time at the end of the tabs |
| Run in progress | The circle at the end of the tabs (152 / 412), the song it is on in its tooltip, Stop, and Check artists running (3 / 9) |
| Run getting ready | A gray circle with "Getting ready" |
| Run finished, sources did not answer | Deezer and Last.fm down: "4 not checked" in red on the circle, the rest in the end-of-run toasts |
| Run stopped | The circle gray where the run did not get to (292 of 412) |
| Run failed with an error | The circle red where the run did not get to, "database is locked" in its tooltip. Pick it while on Artists: a toast says the artist check stopped early, with no error code |
| Run found nothing new | A green circle, "Nothing new to check" in its tooltip |
| First run done (auto-fix question) | The "Apply sure fixes on their own?" dialog, each time it is picked |
| Clean library, no run yet | Every tab's empty message |
| Backend not reachable | Every tab's "not reachable" message |

**Run now** switches to Run in progress and **Stop** to Run stopped. Going from Run in progress to a finished state shows the end-of-run toasts.

## What the data covers

- **To review:** song cards for every AcoustID answer (matched, weak, unknown, no recording, key refused, error, off, no key, fingerprint tool missing, file unreadable, not recorded), every match (album, sound, ISRC, name, none), every note (single, has genre, artist genre, title reading, unsure track), guesses, several suggestions per field, covers (one link that never loads, and applying it fails), releases to choose from and the release search (鬱P has too many releases to list). An album group of three 中村さんそ songs. Album rename cards with a locked song and a song on another release, one fitted by song lengths only, one with no album yet.
- **Fields:** each of the 22 fields the cleanup writes changes at least once across To review and History.
- **Repair:** three songs, one locked. **Duplicates:** same recording (one locked: its lock opens Locked at that song; Not a duplicate on one song leaves the other two), maybe the same song, an album shown as 2 albums (sure) and as 3 (unsure). **Missing info:** songs missing cover, year and genre in every mix, and two albums with missing songs (one song owned under another name, one downloaded and not checked yet, one long list); the ⋯ menu answers a song and Undo answers brings them back. **Artists:** wrong artist, missing picture, a wrong artist with no suggestion, fixed; click the new picture's place to pick your own (Use these then sends nothing while samples show). **Uploaders:** all three rule kinds and two suggestions. **History:** a run (with an undone change and invisible changes), the day's download fixes, an album join, a daily run; searching adds an older run. Undo a whole run to see the "changed since" dialog. **Locked:** every scope and reason.
- **Settings > Library cleanup** shows sample settings too, and Check sources gives a sample result.

The data lives in `src/renderer/features/mubox/health/samples/sample-data.ts`.
