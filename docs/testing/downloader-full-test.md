# Downloader: full manual test

A step-by-step test of the whole Downloader on branch `feat/spotify-import-clean`, for a Claude session on the Windows PC driving the app with computer use. **Test only: change no code, commit nothing.** Follow the steps in order, and give each step ID a result in the report at the end.

Related guides: [downloader-consistency.md](downloader-consistency.md) (setup details, `report.py`, duplicate checks) and [downloader-speed.md](downloader-speed.md) (timing snippets).

## Before you start

- **Steps marked ⚠ write, move or delete real files in the music library.** Before the first ⚠ step, ask the user in one message whether you may run them, and on which profile. With no yes, skip every ⚠ step and mark it `skipped (no OK)`.
- The safest run uses the throwaway profile and an empty music folder (setup step S4). Then the ⚠ steps only touch that folder.
- Words in **bold** are the exact labels, tooltips and messages the app shows. If the app shows different words, that is a fail: write down what it showed.
- "Card" means the grid view, "row" the list view. The view toggle is the icon button at the right end of the toolbar.
- Take a screenshot for every fail, and wherever a step says so.

### Capturing animations

A few steps check movement (the link box gliding, covers fading in, cards holding still). Either:

- take a burst of screenshots, one every 100 to 200 ms, while the movement runs, or
- record a short clip, then cut it into frames (only if `ffmpeg` is already installed; don't install it without the user's OK):

  ```powershell
  ffmpeg -f gdigrab -framerate 30 -t 4 -i desktop "$env:TEMP\clip.mp4"
  ffmpeg -i "$env:TEMP\clip.mp4" -vf fps=10 "$env:TEMP\frames\%03d.png"
  ```

Look at the frames for jumps, flashes or elements moving that should stay still.

## Links you need

Ask the user for one link of each kind, or find them yourself on the sites. Write down every link you used in the report.

| Name | What it is | Example shape |
| --- | --- | --- |
| YT-VIDEO | a YouTube video | `https://www.youtube.com/watch?v=<id>` |
| YT-SHORT | a youtu.be link | `https://youtu.be/<id>` |
| YTM-SONG | a YouTube Music song | `https://music.youtube.com/watch?v=<id>` |
| YT-PLAYLIST | a public YouTube playlist, 20 to 60 songs | `https://www.youtube.com/playlist?list=PL...` |
| YT-IN-LIST | a video opened from that playlist | `https://www.youtube.com/watch?v=<id>&list=PL...` |
| YT-MIX | a mix (Radio) started from a song | `https://www.youtube.com/watch?v=<id>&list=RD<id>` |
| YT-MYMIX | a personal mix | `...&list=RDMM...` or `list=RDTMAK5uy_...` |
| YTM-ALBUM-PL | a YouTube Music album playlist | `https://music.youtube.com/playlist?list=OLAK5uy_...` |
| YTM-ALBUM-PAGE | a YouTube Music album page | `https://music.youtube.com/browse/MPREb_...` |
| SP-SONG | a Spotify song | `https://open.spotify.com/track/<id>` |
| SP-ALBUM | a Spotify album, 8 to 15 songs | `https://open.spotify.com/album/<id>` |
| SP-PLAYLIST | a Spotify playlist with more than 100 songs | `https://open.spotify.com/playlist/<id>` |
| SP-SHORT | a Spotify share link | `https://spotify.link/<code>` or `https://spoti.fi/<code>` |
| SP-URI | a Spotify URI | `spotify:track:<id>` |
| BAD-VIDEO | a removed or private YouTube video | any `watch?v=` link that YouTube says is unavailable |

## S. Setup

| ID | Do | Expect |
| --- | --- | --- |
| S1 | In `C:\Users\Phos10\Projects\feishin-mubox` and `C:\Users\Phos10\Projects\mubox`, run `git checkout feat/spotify-import-clean` and `git pull`. | Both on the branch, up to date. Note both commit ids in the report. |
| S2 | Ask the user whether the player's packages are installed. Run `pnpm install` only if they say so. | |
| S3 | Close any running Mubox. In the player folder run `pnpm dev`. | The app opens; the backend starts from `..\mubox\app`. |
| S4 | Optional, for a clean run: quit, then `pnpm exec electron-vite dev -- --user-data-dir="$env:TEMP\mubox-test"`. On the setup screen click **Change...**, pick a new empty music folder, then Start. | The app opens on an empty library. |
| S5 | Open the backend log (the local app's Open logs button, file `backend.log`) and keep it open. | |
| S6 | Click **Downloader** in the sidebar. | The page title is **Downloader**. |

## L. Link box and chips

| ID | Do | Expect |
| --- | --- | --- |
| L1 | Look at the empty page. | The link box sits in the middle of the page with the placeholder **Paste songs, albums or playlists from YouTube, YouTube Music or Spotify**. Under it the tabs **Activity** and **Recently downloaded**, and no list. |
| L2 | Hover the two buttons at the bottom right of the box. | A paperclip button with tooltip **Add audio files from this PC** and a search button with tooltip **Find songs**. The search button is disabled while the box is empty. |
| L3 | Paste YT-VIDEO. | It turns into a chip at once: YouTube icon, the word **Video**, a thin line, then the video id. No From/Max numbers. |
| L4 | Hover the chip. | The tooltip shows the full link, then **Double-click to edit**. |
| L5 | Paste YTM-SONG. | Chip with the YouTube Music icon and **Song**. |
| L6 | Type YT-SHORT by hand (don't paste) and don't press anything yet. | It stays text while you type. |
| L7 | Press Space. | It becomes a **Video** chip. |
| L8 | Type YT-PLAYLIST and press Enter. | **Playlist** chip with a line, then **1** – **500** after the id. |
| L9 | Paste YT-IN-LIST. | A **Playlist** chip (a video inside a playlist counts as the playlist). If the same playlist is already a chip, no second chip appears. |
| L10 | Paste YT-MIX. | **Mix** chip with **1** – **50**. |
| L11 | Paste YT-MYMIX. | A warning toast **My Mix links cannot be downloaded.** Only the video in the link (if it has one) becomes a **Video** chip. |
| L12 | Remove that chip, then paste YT-MYMIX again. | No second toast while the box still has text in it. |
| L13 | Paste YTM-ALBUM-PL. | **Album** chip, YouTube Music icon, **1** – **500**. |
| L14 | Paste YTM-ALBUM-PAGE. | **Album** chip. |
| L15 | Paste SP-SONG, SP-ALBUM, SP-PLAYLIST and SP-URI in one paste, separated by spaces. | Four chips with the Spotify icon: **Song**, **Album** with **1** – **100**, **Playlist** with **1** – **100**, and **Song**. |
| L16 | Paste SP-SHORT. | Spotify icon and **Link**, no numbers. |
| L17 | Type `hello` and press Enter. | It stays as plain text after the chips (not a chip). |
| L18 | Double-click the YT-VIDEO chip. | It turns into an editable text field holding its link. |
| L19 | Change the link into `notalink` and press Enter. | A chip with a red warning icon and **Not a link**. Its tooltip: **Not a link mubox can check. Double-click to edit it.** |
| L20 | Double-click it, type YT-VIDEO back, then press Escape. | The chip goes back to **Not a link** unchanged. |
| L21 | Double-click it again, type YT-VIDEO, then click outside the box. | It becomes a **Video** chip again, in the same place. |
| L22 | Click the ✕ on one chip. | That chip goes; focus is in the box. |
| L23 | Click into the empty end of the box and press Backspace with nothing typed. | The last chip is removed. |
| L24 | Click anywhere in the box between chips. | The text cursor goes to the end of the box. |
| L25 | Screenshot a row of chips. | Icon, word, line and id sit on one line, centered on the same height. A long id ends with "…". |

## R. From and Max on a chip

Use the YT-PLAYLIST, YT-MIX and SP-PLAYLIST chips.

| ID | Do | Expect |
| --- | --- | --- |
| R1 | Hover the first and the second number of the playlist chip. | Tooltips **From song** and **At most this many songs**. |
| R2 | Click the second number, type `30`, press Enter. | It shows **30**. The field is exactly as wide as its digits. No border; a light background shows only while you type. |
| R3 | Click the first number, type `abc`. | Letters are not typed. |
| R4 | Type `0`, press Enter. | It goes back to the last value (From starts at 1). |
| R5 | Set Max to `99999` and press Enter. | It becomes **5000** (the cap for a playlist or mix). |
| R6 | On the SP-PLAYLIST chip set Max to `500`. | It becomes **100** (Spotify's cap). |
| R7 | Set From to `10` on the playlist chip, then press Escape before Enter. | It goes back to the value before. |
| R8 | Double-click a number. | Only the number is selected; the chip does not turn into a text field. |
| R9 | Double-click the playlist chip's id, press Enter without changing it. | The chip comes back with the same From and Max you set. |
| R10 | Set the playlist chip to From `5`, Max `10`. Keep it for C1. | |

## P. The box across pages

| ID | Do | Expect |
| --- | --- | --- |
| P1 | With chips in the box, go to Albums, then back to Downloader. | The same chips, with their From and Max, and the typed text are still there. |
| P2 | Restart the app (close it, run `pnpm dev` again), open Downloader. | The box is empty (chips are kept in memory only). Re-paste what you need for the next section. |

## C. Check

| ID | Do | Expect |
| --- | --- | --- |
| C1 | With only the YT-PLAYLIST chip (From 5, Max 10) in the box, press Ctrl+Enter. Capture the movement. | The box glides to the top and shrinks to just its chips (no buttons), without a jump. A spinner shows on the search button. Then a success toast **1 link ready**. |
| C2 | Look at the songs. | Six songs at most (5 to 10) as cards under the **Activity** tab, each with its cover filling the square. |
| C3 | Click the one-line box at the top. | It grows again at the top, with its buttons. Clicking elsewhere shrinks it back. |
| C4 | Paste `hello world` alone and press Ctrl+Enter. | An error toast; the box does not move to the top and shows no spinner. |
| C5 | Paste BAD-VIDEO with YT-VIDEO and check. | Error toast titled **1 of 2 links couldn't be read**, with one line: the bad link's id (first 6 characters, then "…"), then a plain reason (for example **This video is no longer on YouTube**), never the full link or "[youtube]". The bad link's chip turns red, shows the reason on hover, and fades back after about 6 seconds. The good one shows its song. |
| C6 | Check SP-SHORT alone. | It is followed to its playlist, album or song and its songs show. |
| C7 | Check SP-PLAYLIST (more than 100 songs). | 100 songs at most, starting at From. |
| C8 | Check YTM-ALBUM-PAGE. | The album's songs show (read as its album playlist). |
| C9 | Check `https://open.spotify.com/playlist/0000000000000000000000` and `https://www.youtube.com/playlist?list=PL00000000000000000000000000000000` together. | Toast **Couldn't read any of the 2 links** with two lines, each a short id and **This playlist is empty, private, or doesn't exist**. Both chips turn red. The box at the top shows both chip rows in full, nothing cut off at the bottom. |

## F. Found songs and Download

| ID | Do | Expect |
| --- | --- | --- |
| F1 | Hover a found card. | A checkbox shows top left and ⋮ top right. A found song to pick has no status mark. |
| F2 | Click anywhere on the card (not on the title link or ⋮). | It is picked: the card takes the library's selected tint, the checkbox stays ticked. Click again: unpicked. |
| F3 | Pick two songs. | **Download 2** appears at the right end of the bottom row, filled, with a download icon. With nothing picked, no Download button. |
| F4 | Hover **Download 2** while other songs are still downloading. | A tooltip with the time these take and the time until all are done. |
| F5 | Look at the bottom row's left side. | **Pick all**, **Pick none** and **Clear found songs** as plain text buttons. |
| F6 | Click **Pick all**, then **Pick none**. | All picked, then none. |
| F7 | Open ⋮ on a found playlist song. | **Remove from the list** and **Remove the whole album or playlist**, plus **Load more songs** if the playlist goes on, and **Open on YouTube**. |
| F8 | Click **Remove from the list**. | Only that song goes. |
| F9 | Check YT-IN-LIST with a playlist that has a video you can open alone, open ⋮ on its song. | **Whole playlist instead** is there; clicking it replaces the song with the playlist's songs. |
| F10 | On a long playlist, click **Load more songs**. | The next songs are added under the same playlist. |
| F11 | ⚠ Pick three songs of YT-PLAYLIST and click **Download 3**. | Toast titled **Download started** with **3 queued** (or **already in library** counts). The found cards turn into downloads; the Activity tab is shown with no filter. |

## O. Already downloaded

Needs F11 done.

| ID | Do | Expect |
| --- | --- | --- |
| O1 | Check YT-PLAYLIST again with the same From and Max. | The three downloaded songs show with a green check mark top left and can't be picked (a click does nothing). |
| O2 | Hover the green mark. | Tooltip **Already downloaded**. |
| O3 | ⚠ Download SP-ALBUM fully. When it is done, check it again. | Every song shows the green **Already downloaded** mark; none can be picked, so no Download button shows. |
| O4 | ⚠ Copy one audio file by hand (Explorer) into the music folder. Wait at least one minute. Then check a Spotify link of that same song. | The song shows as already downloaded, though mubox never downloaded it. |
| O5 | After all ⚠ downloads, run `python report.py --db <db>` in the backend's `app` folder (see downloader-consistency.md). | Exit code 0: no song downloaded twice. Paste its summary in the report. |

## D. Downloading, the ring and Clear finished

| ID | Do | Expect |
| --- | --- | --- |
| D1 | ⚠ Download SP-ALBUM (another one, 8 to 15 songs). | Cards for every song. Toast part **N Spotify songs to find on YouTube**. |
| D2 | Look left of the toolbar. | A ring split by status (green downloaded, orange to pick, red failed, grey waiting), a vertical line after it, and a short time left like **~3m** while songs wait. |
| D3 | Hover the ring, then Tab to it with the keyboard. | Tooltip like **3 downloaded · 1 to check · 5 waiting** both ways. |
| D4 | Hover the time left. | **Time left, estimated from how fast recent downloads finished: …** |
| D5 | Wait until every song has ended. Capture the page. | The ring stays, showing how the batch ended. The cards stay in Activity with their marks. The page does not jump back to the empty middle state. |
| D6 | Click **Clear finished** in the bottom row. | Downloaded and already downloaded songs leave Activity. Failed and to-pick songs stay. The ring goes once nothing is open. |
| D7 | Open **Recently downloaded**. | The songs cleared in D6 are there (downloaded ones only, not the already downloaded ones). |
| D8 | ⚠ Start a new Download. | The ring counts only the new batch. |

## M. Status marks on cards

Use the songs from D and F, plus G and N below for failed and canceled. For each kind, hover the mark and screenshot it once in the dark theme.

| ID | Kind | Expect |
| --- | --- | --- |
| M1 | Waiting / searching | Blue, a circle half filled. Tooltip **Waiting** or **Searching YouTube**. |
| M2 | Downloading | Blue, three quarters filled. Tooltip **Downloading**. |
| M3 | Needs your pick | Orange, a quarter filled. Tooltip **Needs your pick**. |
| M4 | Failed | Red ✕ in a circle. Tooltip **Failed: <reason>**, the reason in two or three plain words (for example **Video unavailable**, **No internet**, **Not found**), never a code or a long message. |
| M5 | Canceled | Purple circle with a slash. Tooltip **Canceled**. |
| M6 | Downloaded / Already downloaded | Green check. Tooltip **Downloaded** or **Already downloaded**. |
| M7 | Any | The mark is a square the same size as ⋮ and as Retry/Choose, with the same corner distance; its icon is the same size as theirs. |
| M8 | Any, on a very light cover | The mark's background is solid (status color mixed into the page background), readable; no shadow; no grey. |
| M9 | Any | Clicking the mark does nothing, the pointer doesn't change, it has no hover or press effect, and Tab never lands on it. |
| M10 | Any | The mark shows without hovering the card. ⋮ shows only on hover. |
| M11 | Recently downloaded | Its cards have no status mark at all. |

## K. Picks, cancel, retry and the song menu

| ID | Do | Expect |
| --- | --- | --- |
| K1 | Find a song with the orange mark (a Spotify song that needs a check). | At its cover's bottom right a list icon button, tooltip **Choose**. |
| K2 | Click it. | Dialog **Choose the right song**: **The Spotify song is “…” by …**, a list of results (each with **Download**, labels like **Official audio**, **YouTube Music song** or **In your library**), **Search on YouTube**, a field **Or paste a YouTube or YouTube Music link** with **Use link**, and **Skip this song**. |
| K3 | Hover **Skip this song**. | **Moves it to Failed. Nothing is downloaded.** |
| K4 | ⚠ Click **Download** on one result. | Toast **Downloading “…”**; the dialog closes; the card becomes a download. |
| K5 | On another pick, click **Skip this song**. | The card turns Canceled (purple). |
| K6 | With two or more songs waiting for a pick, look at the bottom row. | **Skip all** sits on the left with the other actions, not on the right. Without picks waiting, no **Skip all**. |
| K7 | Click **Skip all**. | They all turn Canceled. Toast **N songs skipped.** with **Undo**. |
| K8 | Click **Undo** in that toast. | They are back with the orange mark, and **Choose** shows the same results as before (no new search). |
| K9 | Open ⋮ on a waiting song. | **Cancel** and **Open on YouTube**. |
| K10 | Click **Cancel**. | It turns Canceled. |
| K11 | With songs waiting, click **Cancel all** in the bottom row. | Dialog **Cancel all waiting songs?** with **Cancel all** and **Keep them**. **Keep them** changes nothing; **Cancel all** cancels them. |
| K12 | On a failed or canceled card, look at the bottom right of its cover. | A refresh button, tooltip **Retry**. |
| K13 | ⚠ Click **Retry**. | The song goes back to waiting. |
| K14 | Open ⋮ on a failed song. | **Retry** and **Remove from list**. |
| K15 | Click **Remove from list**. | It leaves Activity; nothing else changes. |
| K16 | With failed songs, look at the bottom row. | **Retry all** and **Clear all failed**. |
| K17 | Open ⋮ on a downloaded song. | **Open album**, **Open on YouTube**, and for an admin and a song found from Spotify, **Wrong song** in red. |
| K18 | Click **Open album**. | The library opens the song's album with that song selected and in view. |
| K19 | Click **Open on YouTube**. | The browser opens the song on YouTube Music. |
| K20 | ⚠ Click **Wrong song** on a downloaded Spotify song. | Dialog **Wrong song?**, **Move to Trash** and **Cancel**. **Move to Trash** moves the file to the Trash and the song waits again (toast says where). |
| K21 | ⚠ On an **Already downloaded** Spotify song in Activity, open ⋮ and click **Not this song**. | Nothing is deleted; the Spotify song goes back to the pick or is searched again (toast says which). |
| K22 | While a ⋮ menu is open, click the top bar of the window (the empty drag area). | The menu closes. Repeat with the Sort and Filter menus. |

## N. Failures, network loss and restart

| ID | Do | Expect |
| --- | --- | --- |
| N1 | ⚠ Check and download BAD-VIDEO (paste it with a playlist that contains an unavailable video, or the video alone if Check accepts it). | It fails. Mark tooltip **Failed: Video unavailable** (or another short reason). |
| N2 | ⚠ Start a download of 10 or more songs, then turn the network off (Wi-Fi off or cable out) for one minute, then back on. | Songs that failed meanwhile show **Failed: No internet**. In list view their row says **Couldn't reach YouTube. Check the internet connection, then retry**. **Retry all** brings them back. |
| N3 | ⚠ Start another batch of 10 or more songs and close the app halfway. Start it again. | Activity shows the batch again: waiting songs go on by themselves, finished ones stay until Clear finished. The ring shows the batch. |
| N4 | After the restart, look at Sort and Filter. | Sort and grid/list are as you left them; no filter is ticked. |
| N5 | Only if YouTube asks mubox to wait during the run (the pill appears beside the page title): hover it. | A pill with a countdown (**Downloads start again in …**), its outline emptying; hover text **YouTube asked mubox to slow down for a while…**; for an admin a **Try now** button beside it. If it never appears, mark N5 `not seen`. |

## T. Toolbar: tabs, views, sort and filter

| ID | Do | Expect |
| --- | --- | --- |
| T1 | Switch **Activity** / **Recently downloaded**. | The tabs sit on their own row above the toolbar; the list under them switches. |
| T2 | Click the view toggle (tooltip **Show as a list** / **Show as cards**). | Cards and rows swap. Rows have a colored state icon, the title, and a line saying what is happening; failed text is red. |
| T3 | In list view, find a song waiting for a pick. | Its row icon is the orange warning icon. |
| T4 | Open Sort on Activity. | **What needs you first**, **Newest first**, **Oldest first**, **Name**, **Artist**, **Album or playlist**. Default **What needs you first**. |
| T5 | Choose **What needs you first** with mixed songs. | Order: needs your pick, failed, in progress, found, already downloaded, downloaded. Within each, songs of one album or playlist stay together in their order. |
| T6 | Open Sort on Recently downloaded. | The same list without **What needs you first**. |
| T7 | While songs are changing state, keep the pointer over the cards for 20 seconds. Capture it. | Cards don't move while the pointer is over them or a ⋮ menu is open. After the pointer leaves, they take their new places at the next update. |
| T8 | Open Filter on Activity. | Ticked list: **Found**, **In progress**, **Failed**, **Needs your pick**, **Downloaded**, **Already downloaded**, none ticked. The menu stays open while you tick. |
| T9 | Tick **Failed** only. | Only failed songs; the filter icon fills. |
| T10 | Tick **Needs your pick** too. | Both kinds show. |
| T11 | Untick both. | Everything shows; the icon is no longer filled. |
| T12 | Tick a status that no song has. | **Nothing here with this filter** and a **Clear** button under it. Click **Clear**: everything shows. |
| T13 | With something ticked, open Filter again. | A **Clear** item at the bottom unticks all. |
| T14 | Open Filter on Recently downloaded. | Album and playlist names, plus **Not from an album or playlist**. |
| T15 | Look at the bottom row and its buttons on both tabs. | The row stays at the bottom even with no actions. Every button is 36 px high with the same side padding as the toolbar's icon buttons. |
| T16 | Look at the toolbar buttons. | Sort, Filter and the view toggle have no background until hovered. |

## V. Recently downloaded

| ID | Do | Expect |
| --- | --- | --- |
| V1 | Open **Recently downloaded** in grid view. | Downloaded songs as cards with covers, no status marks. |
| V2 | Click a downloaded song's title. | It opens the song in the library. |
| V3 | Click **See all in Tracks**. | The Tracks page opens. |
| V4 | Click **Clear all**. | The list empties: **Your songs are still in your library. New downloads show up here.** Toast **List cleared.** with **Undo**. |
| V5 | Click **Undo**. | The songs are back. Nothing was deleted from the library in V4. |
| V6 | ⚠ Download a song after a Clear all. | Only the new song shows. |
| V7 | In list view, look at a song added as a copy to another album (if any). | Its line says where the copy went. Songs already in the library that were not downloaded don't show here. |

## G. Layout, covers and resize

| ID | Do | Expect |
| --- | --- | --- |
| G1 | With 30 or more cards, scroll the grid. | Covers fade in one by one; no horizontal scrollbar anywhere on the page. |
| G2 | Look at YouTube covers. | They fill the square, cut at the sides, with no bars above, below or beside. A song with no cover shows the plain tile with a music icon. |
| G3 | Make the window narrow, then wide. | The grid reflows; no horizontal scrollbar; the bottom row stays at the bottom. |
| G4 | Open the right panel (Now playing / queue) from the player bar, then close it. Capture it. | The page reflows once; the panel slides in over its column; no horizontal scrollbar. |
| G5 | Optional: run the timing snippets in downloader-speed.md. | Note the numbers. |

## A. Light and dark

| ID | Do | Expect |
| --- | --- | --- |
| A1 | In Settings, switch to a light theme (for example Default Light). Go back to the Downloader. | Every status mark, the ring, chips, toasts and the orange row icon are readable. Screenshot each status mark kind once. |
| A2 | Switch back to the dark theme. | The same. |

## H. Add files (local app only)

| ID | Do | Expect |
| --- | --- | --- |
| H1 | ⚠ Click the paperclip button and choose one audio file. | Toast **1 file added to the library.** |
| H2 | ⚠ Drag an audio file onto the page. | The page shows it can be dropped; the file is added the same way. |

## Report

Send one message in this format:

```
Downloader full test: <date>, player <commit>, backend <commit>, profile <normal | throwaway>
Links used: <name: link, one per line>

PASS: S1 S3 ...
FAIL:
- <ID>: <what happened> (screenshot: <file>)
SKIPPED:
- <ID>: <why: no OK, not seen, not the local app...>

report.py: <exit code and summary line>
Notes: <anything odd that no step covers>
```

Keep every fail's screenshot, and frames for the movement steps (C1, D5, G4, T7).
