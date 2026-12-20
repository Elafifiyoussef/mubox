# Testing the Downloader: one song, one video, downloaded once

A guide for checking, by hand or by an agent on the PC, that the Downloader never downloads a song twice and always lands on the same video for the same song. Branch `feat/spotify-import-clean` in both repos.

## What should happen

| Case | Expected |
| --- | --- |
| A YouTube or YouTube Music link (video, playlist, mix, album) with songs already in the library | Check shows those songs greyed with the green tick; they can't be picked and are not sent. |
| A YouTube Music album link with songs already in the library | Nothing downloads for them; Recently downloaded lists them as "Already in your library" (or "added as a copy" when they sit in another album). |
| A Spotify link, song already in the library under the same title, version, artist and a length within 7 s | Check shows it with the tick (not pickable). If downloaded anyway (another link), it appears in Recently downloaded as "Already in your library, not downloaded again". |
| A Spotify song matched once before (any link) | The same YouTube video every time; skipped while its file is in the library. |
| A Spotify song whose library copy has another title (translated, romanised) by the same artist, same length to the second | Nothing downloads by itself: it waits under Needs check, the library song first, marked "In your library", with "This one". |
| A Spotify song not in the library | A Topic upload ("Artist - Topic", shown as "Official audio") or a YouTube Music song is taken before a music video or lyric video. Another upload downloads only when neither exists. |
| Choose the video: a result already in the library | Marked "In your library"; choosing it downloads nothing and the toast says it is already in your library. |
| Recently downloaded, "Not this song" on a song matched to the library | Nothing is deleted; the Spotify song goes back to Needs check (or is searched again). |

Display, in grid and in list:

- Recently downloaded covers the whole Activity area: no mark, menu or chip of the cards under it shows through.
- YouTube covers fill the square, cropped at the sides, with no black bars above, below or beside them.

## Setup

1. Pull `feat/spotify-import-clean` in the player (`C:\Users\Phos10\Projects\feishin-mubox`) and the backend (`C:\Users\Phos10\Projects\mubox`). `pnpm dev` in the player runs the backend from `..\mubox\app`.
2. `pnpm dev` keeps its data in `%APPDATA%\mubox-dev`. The installed app uses `%APPDATA%\mubox`, so don't check a dev round against that one.
3. Optional, to start clean without touching your library: quit the app, then start it on a throwaway profile:

   ```powershell
   pnpm exec electron-vite dev -- --user-data-dir="$env:TEMP\mubox-test"
   ```

   Its data is in `%TEMP%\mubox-test-dev`. On the setup screen, click Change... and choose a new, empty music folder before Start: the screen proposes your real one.
4. Keep the backend log open: the local app's Open logs button opens the logs folder; the file is `backend.log`.

## Links to try

Use a variety, each once, then each a second time:

- a Spotify song, album and playlist whose songs are not in the library yet;
- a Spotify album and a Spotify playlist that share songs (the shared ones must not download twice);
- a Spotify song whose title is in another language than its YouTube upload (Japanese, Korean);
- a Spotify song with a live, remix or acoustic version on YouTube;
- a YouTube Music album link and a YouTube playlist containing songs already downloaded from Spotify;
- a YouTube link to the music video of a song already downloaded as a Topic upload (this one is a known limit: a pasted video link is downloaded as asked, only Spotify songs are matched by name).

## Checking

After each round, from the backend folder (`C:\Users\Phos10\Projects\mubox\app`), with the app's database:

```powershell
$db = "$env:APPDATA\mubox-dev\data\mubox.db"   # throwaway profile: "$env:TEMP\mubox-test-dev\data\mubox.db"
python report.py --db $db
python report.py --db $db --json > report.json
```

It changes nothing. It lists every Spotify song with its state, the video it went to, whether that download ran or was skipped, and why (for example `YouTube Topic upload, same title, artist and length` or `Already in library: Same title and artist, length 4:16 (Spotify 4:15)`), the Spotify songs remembered, and the possible duplicates: library songs with the same title and artist under two videos. **Exit code 1 means a duplicate was found**, so a test round passes when it exits 0.

The backend log has one line per decision, for example:

```
match find=12 spotify=2takcwOaAZWiXQijPHIx7B 'Lemon' by 'Kenshi Yonezu' -> SyMhYRGbSy4 [skipped] Already in library: ...
```

`[skipped]` means nothing was downloaded; `[queued]` means it downloads; `[needs_check]` means it waits for a choice.

A pass for the whole test:

- `report.py` exits 0 after every round;
- the second round of every link downloads nothing new (all `[skipped]` or ticked at Check);
- the same Spotify song always shows the same video id in `report.py`;
- every downloaded video for a song that has a Topic upload is that upload (its `why` says Topic or YouTube Music).

## Backend tests

```powershell
cd C:\Users\Phos10\Projects\mubox\app
python -m pytest test\test_owned.py test\test_finds.py -q
```

`test_owned.py` covers the library match (same, maybe, another artist, versions, lengths), the remembered Spotify songs, a match marked wrong, the in-library marks and `report.py`; `test_finds.py` covers the Topic-first matching.
