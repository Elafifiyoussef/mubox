# Library Health: full manual test

A test of every button on Library Health with a real, mixed library, in a separate copy of the app. **Test only: change no code, commit nothing, push nothing.** Follow the steps in order and give each step ID a result in the report at the end.

Related guides: [library-cleanup-checks.md](library-cleanup-checks.md) (what the cleanup itself must get right) and [library-health-samples.md](library-health-samples.md) (the made-up data and its states).

## Rules

- **Never touch these:** `%USERPROFILE%\Music\mubox`, `%APPDATA%\mubox`, `%APPDATA%\mubox-dev`, `%APPDATA%\feishin`, and anything on `D:`. Copying songs out of `Music\mubox` is fine; nothing may be written, moved or deleted there.
- **The two project folders are read only for you.** Their changes are not committed yet, so never run `git checkout`, `pull`, `stash`, `reset`, `restore` or `clean` there. You work in a copy (S2).
- **Close only what you started.** Quit the test app with its own window's close button. Never stop programs by name or by a search on their command line: that closed the user's own Mubox once.
- Never read or print the keys in the user's real database, and never reuse their Navidrome login.
- Words in **bold** are the exact words the app shows. Different words, a raw `{{name}}` or a text like `mubox.cleanup.x` is a fail.
- Inside the copy you may run every step, also the ones that change or delete songs. That is what the copy is for.

## How to look and click

Drive the app through its debugging port (9333, see S3): real mouse and key events with `Input.dispatchMouseEvent` and `Input.dispatchKeyEvent`, and `Page.captureScreenshot` for pictures. This leaves the user's mouse alone. Control the screen itself only for what the port can't do (Windows' file picker, a click on the title bar).

- Take a screenshot **before and after every action, and look at it**. Finding the button in the page is not a pass; the screen must show the right result.
- For movement (accordions, the run's circle, the fading highlight) take several pictures, 100 to 300 ms apart.
- After every action also check the page's console and network for errors. A red error or a failed request is a finding, even when the screen looks right.
- After every action that says it changed something, check that it is really true: the tags in the file, the entry in **History**, and the page after Ctrl+R.

## S. Setup

| ID | Do | Expect |
| --- | --- | --- |
| S1 | Write down `git rev-parse HEAD` and `git status -s` of both project folders. Save the size and time of every file in `Music\mubox` to a list in your own temp folder. | You can prove at the end that nothing changed there. |
| S2 | In your own temp folder make `lh\feishin-mubox` (all of the player folder except `node_modules`, `.git`, `out`, `dist`, `release`) and `lh\mubox\app` (the backend's `app` folder except `__pycache__`). In `lh\feishin-mubox` run `pnpm install --offline --frozen-lockfile`. | About 450 MB copied and 30 seconds for the packages. Don't link to the original `node_modules`: fonts get blocked and the user's running app loses its cache. |
| S3 | In `lh\feishin-mubox`, set `MUBOX_RUNTIME_DIR` to `<backend folder>\dist\desktop-runtime`, then run `pnpm exec electron-vite dev --remoteDebuggingPort 9333 -- --user-data-dir="<temp>\lh\profile"` in the background. | A new window opens. Its data goes to `<temp>\lh\profile-dev`. The user's own Mubox may stay open. |
| S4 | Don't press Start on the setup screen: it proposes the user's real music folder. Run `window.api.localLibrary.setup({ musicFolder: '<temp>\\lh\\music', username: 'tester' })` in the page (create the empty folder first). | `window.api.localLibrary.status()` says `running` with your folder. Home opens, empty. |
| S5 | Check that the backend is the copy: `lh\profile-dev\logs\backend.log` exists, and the backend's `/cleanup/duplicates` answer has `apart`. | If not, stop and report it. |
| S6 | Ask the user **once**: "Do you want to type your AcoustID key into the test app yourself? Without it, recognizing songs by sound is not tested." Go on meanwhile. | No answer or no: mark the steps that need it as skipped. |

## D. The test songs

Aim for **100 to 150 songs**. Take about half as copies from `Music\mubox` (copy the files, chosen for variety) and download the rest with the test app's own Downloader (at most 80 downloads). Put a table in the report: which songs, from where, and which kind each one covers. Cover every line, with 3 or more songs where possible.

| Kind | What to include |
| --- | --- |
| Languages and scripts | Japanese (kanji, kana, romaji titles), Korean, Chinese simplified and traditional, Arabic, Hebrew, Russian, Greek, Thai, Hindi, French, Spanish, Portuguese, German, Turkish, Vietnamese, English |
| Mixed scripts | A title in two scripts, an artist known by two names (鬱P / Utsu-P), emoji and symbols (♡, ✩, ★), full-width letters |
| Music types | Pop, rock, metal, hip-hop, electronic, jazz, classical (composer and performer differ, several movements), soundtrack, game music, folk, Vocaloid with several voice synths, instrumental |
| Versions | The original with its live, remix, acoustic, instrumental, cover, sped-up, remastered and "feat." versions |
| Uploads | An official artist channel, a "- Topic" channel, a label, a fan channel, a title with "(Official Video)", "[MV]", "【】" or quotes |
| Albums | One full album, one with a few songs missing, one split over two spellings, one with two discs, a compilation with various artists, a single, an EP, the same song on a single and on an album |
| Artists | Two different artists with the same name, one with no picture on Deezer, a group and its member, a name with "&", "/", "," or "×" |
| Copies | The same recording two times and three times in different formats and qualities; two songs with the same name that are not the same song |
| Files | MP3, FLAC, M4A, Opus, OGG and WAV. With good tags, wrong tags, no tags, no cover, no year, no genre, a very large cover, a very long title (100+ characters), a title that is only symbols |
| Odd lengths | Under 30 seconds, over 20 minutes |
| Broken | A cut-off file, an empty file, a text file renamed to .mp3. Add these last, after a normal run |

If you can't get a kind, make it by editing the tags of a copy, and write "made by hand" in the table.

## P. Every state, with sample data

Sample data is on from the start. Go through this part before the real runs.

| ID | Do | Expect |
| --- | --- | --- |
| P1 | Open **Library Health**. For each of the 10 choices in the **State** list, open every tab and take a screenshot. | Each looks as library-health-samples.md says. Empty tabs have a message, no tab is blank. |
| P2 | In **Run finished**, press every button on every tab once. | Every press shows a result: something changes, opens or a message appears. A button that does nothing is a fail, except where library-health-samples.md says the lists stay as they were. |
| P3 | Press **Turn off** in the sample bar. | The bar goes, and the page shows your real test library. **It must stay off for all later parts.** |

## R. Runs

| ID | Do | Expect |
| --- | --- | --- |
| R1 | Look at every tab before the first run. | Clear empty messages. |
| R2 | Press **Run now**. | **Cleanup started. You can keep listening.** The circle first says **Getting ready**, then fills up. |
| R3 | While it runs: hover the circle, change tabs, scroll, play a song, open other pages and come back. | The song it is on shows in the tooltip. Nothing jumps, freezes or gets cut off. |
| R4 | Press **Stop**, then **Run now** again. | It stops, says how far it got, and carries on from there. |
| R5 | When the first run ends, read the question **Apply sure fixes on their own?** and check History. | No file changed yet. Choose **Let me review them**. The question doesn't come back after a restart. |
| R6 | Press **Run now** with nothing new. | **Nothing new to check** in the circle's tooltip. |
| R7 | Press **Check every song again**. | All songs are looked at again; answers you gave are still kept. |
| R8 | Close the app in the middle of a run and open it again. | No damage, and the next run carries on. |
| R9 | Add the broken files, then run. | They are counted as not checked, and all others still are. |
| R10 | After J (settings), turn on **Apply sure fixes on their own** and run on new songs. | Sure fixes are applied and listed in History; the rest waits in To review. |

## C. To review

Use a different real card for each step, and as many languages as you can.

| ID | Do | Expect |
| --- | --- | --- |
| C1 | Look at the grid. | Every card has two squares on the left (number of changes, song or album), a title and a line under it. Long names are cut with "…", also in Arabic and Hebrew. |
| C2 | Hover a card. | The squares turn solid; the **X** (**Turn down**) and check (**Apply**) buttons appear at the bottom right. |
| C3 | Apply one card with its check button; turn down another with X. | Each leaves the grid. The first is in the file and in History; the second changes nothing and is under Locked as **suggestion turned down**. |
| C4 | Click a card. Read every line in the panel. | Old text in red, new text in green, only the changed part marked. No number or id you can't understand. |
| C5 | For every kind of field you find (title, artist, artists, album, album artist, year, genre, track, disc, cover, song IDs ...): choose another suggestion, choose the current value, choose **Type my own**. | The choice shows at once, and **Apply** writes exactly that. |
| C6 | **Type my own** with: Arabic, Japanese, an emoji, 200 characters, only spaces, nothing. | It never writes something you didn't see. Empty shows as **empty**. |
| C7 | Cover: a suggested one, **Use an image link** (a good link, a web page, a dead link), **Choose image** (JPEG, PNG, WebP, a text file, one over 10 MB). | Good ones are applied. Bad ones say why, and the cover stays on its card. |
| C8 | Press **Recheck**. | A message says what was found. |
| C9 | Press **Never change this song**. | The card goes; the song is under Locked. |
| C10 | **This song is on**: use another listed release. Then **Search for another…**: find an artist, find a release by name, in Latin and in the original script, with nonsense, with an artist who has very many releases. | **Use this one** changes album, track, year and cover together. Nothing found and too many are explained. |
| C11 | A group card (several songs of one album): open it, then **Apply to the N songs**. | Every song gets what its own card showed. |
| C12 | An album rename card: **Apply to the others**, **Keep the old name**, and with a locked song **Unlock and check again**. | As the button says. Locked songs keep their name. |
| C13 | Press **Accept all sure fixes** with some sure and some unsure cards open. | Only the sure ones are applied. The message's number is right. |
| C14 | Close the panel each way you can: its X, Escape, a click beside it, another card, another tab, another page, Back. | It closes, with no choice applied by accident. |

## G. Repair

The tab shows only when there is something to repair. If real songs don't make one, add a few to the **test** database, following the backend's own tests (`app/test/test_repair.py`), and say so in the report.

| ID | Do | Expect |
| --- | --- | --- |
| G1 | Look at the list. | The current album in red and the new one in green, with the track number. |
| G2 | Press **Leave it** on one. | **The song stays where it is.** It leaves the list. |
| G3 | Press **Move N songs back** with one song locked. | The others move, the locked one stays, History has the entry. |
| G4 | Undo it in History. | They are back where they were. |

## U. Duplicates

| ID | Do | Expect |
| --- | --- | --- |
| U1 | Check every group against the songs you put in. | Real copies are found. A live, remix or cover version is not listed as the same recording. Write down each miss and each false one. |
| U2 | Is **Best copy** really the best one? | Compare format and quality with the files. |
| U3 | In a group of three, press **Not a duplicate** on one song. | That song goes; the other two stay, also after a new run and a restart. |
| U4 | In another group of three, do that on the best copy. | Another song becomes the best copy. |
| U5 | Press **None are duplicates** on a group of three and **Not a duplicate** on a group of two. | The group goes and stays away. Adding another copy brings it back. |
| U6 | Press **Move the others to trash...**: cancel once, then confirm. | Cancel changes nothing. Confirm moves all but the best copy and locked ones; they are in Trash and can be restored. |
| U7 | Lock a song of a group, then click its lock. | Locked opens at that song. The highlight fades and is gone after about 3 seconds. |
| U8 | An album shown as several: **Join into one album** on one, **Not the same album** on another. | Navidrome shows one album after its scan; the other is not listed again. |

## M. Missing info

| ID | Do | Expect |
| --- | --- | --- |
| M1 | Open an album with missing songs. | The missing songs are right: compare with the real track list. The count and cover fit. |
| M2 | Press the YouTube button. | A useful search opens. Try one in Japanese, one in Arabic and one in Korean. |
| M3 | Download a missing song with the Downloader, then come back. | Without a new run, it leaves the list and the count goes up, or it says **You downloaded it. The cleanup still has to check it.** Write down how long it took. |
| M4 | On a waiting song, choose **Yes, this is it**. | It leaves the list and the count goes up. |
| M5 | On a song you have elsewhere, choose **This one is fine**. | The same. |
| M6 | Choose **I have it…**. Search by title, by artist, in another script, with nonsense. Close it once without choosing, then choose a song. | Results fit the search. Closing changes nothing. Choosing makes the song leave the list. |
| M7 | Choose **Don't show again**. | It leaves the list; the count stays. |
| M8 | Move the song chosen in M6 to the trash. | The missing song is listed again. |
| M9 | Answer every song of one album. | The album goes. When none are left, the page says **You found or hid every missing song.** |
| M10 | Press **Undo N answers**. | All are back. No file changed and History has nothing about any of this. |
| M11 | Look at **Songs without a cover, a year or a genre**. | The marks fit the files. Fix one by hand: after a run it is gone. |

## A. Artists

| ID | Do | Expect |
| --- | --- | --- |
| A1 | Press **Check artists**. | It runs, shows its progress and lists artists whose picture or biography looks wrong. Check with your same-name artists. |
| A2 | **Use these** on one, **Keep Navidrome's** on another. | The first shows the new picture in Navidrome and on the artist's page. The second stays. |
| A3 | Click a picture's place to pick your own (JPEG, PNG, a text file, one over 10 MB), then **Use these**. | You see it before it is sent. Bad files are refused with a reason. |
| A4 | Press **Undo**. | The old picture is back, on the artist's page too. |

## L. Uploaders

| ID | Do | Expect |
| --- | --- | --- |
| L1 | **Add a rule…** once for each of the three kinds. Try saving with an empty field, a channel that doesn't exist, and one that already has a rule. | Right rules are saved; the message says how many songs are looked at again. Wrong ones are explained. |
| L2 | **Change** a rule, then **Remove** it. | Same as above; the rows are up to date. |
| L3 | On a suggestion: **Add this rule** on one, **Don't suggest it again** on another. | The first moves to the rules. The second never comes back, also after a run. |

## H. History

| ID | Do | Expect |
| --- | --- | --- |
| H1 | Compare five entries with the files. | Before and after are right, covers too. |
| H2 | Undo one field, then **Undo this song**, then **Undo this run**; cancel each once first. | The files are exactly as before. The rows say **undone**. |
| H3 | Undo something you have changed by hand since. | Your own change stays, and the page says so. |
| H4 | Undo while another program holds the file open. | It says the song could not be written; nothing is half done. |
| H5 | Search by song, artist and field, in several scripts, and for something that isn't there. | Right results; **No changes match** for the last. |
| H6 | Open and close many entries, one inside another. | Nothing overlaps, no doubled lines, covers don't touch the lines. |

## K. Locked

| ID | Do | Expect |
| --- | --- | --- |
| K1 | Make one lock of each kind: edit a tag in Edit Metadata, **Don't change** in a song's right-click menu (**The whole song** and **Only this field**), **Don't change this album**, **Don't change this artist**, turn a suggestion down, undo a change, change a tag in another program. | Each is listed with the right name and reason. |
| K2 | Use every filter (All, Song, Field, Album, Artist). | Each shows only its kind, or a message when empty. |
| K3 | Run. | Nothing locked was changed. Check the files. |
| K4 | Press **Unlock** on each kind and run again. | They are looked at again. |
| K5 | Click a lock in Duplicates and in Repair, for the first and for the last song of a long list. | It scrolls to the right row each time. |

## J. Settings > Library cleanup

| ID | Do | Expect |
| --- | --- | --- |
| J1 | Change every setting there to every value, and restart once. | It is kept, and does what its text says. |
| J2 | **Check sources**. | Every source gets an answer you can understand. |
| J3 | Each source off alone, then all off, then run. | The run ends normally and says what it could not do. |
| J4 | **Apply without asking from** at its lowest and highest. | The number of changes made on their own fits. |
| J5 | **Album names** Original and Romanized; **Names in other scripts** with all three choices; **Keep "feat." in titles** on and off. | Right for Japanese, Korean, Chinese, Arabic and Russian names, in the files and in the player bar. |
| J6 | A wrong key for AcoustID, Last.fm and Discogs. | It says the key is refused, with no code. |
| J7 | **Fix albums when downloading** off, then download a song. | Its album isn't changed. A missing song leaves the list only after the next run. |
| J8 | Listening history: play, skip, **Export**, **Clear**. | The numbers fit. |

## X. Combinations

| ID | Do | Expect |
| --- | --- | --- |
| X1 | One song with an open card that is also a duplicate, missing info and on a rule's list: apply its card. | Every tab agrees afterwards. |
| X2 | Move a song with an open card to the trash, then restore it. | The card goes and comes back; no errors. |
| X3 | Lock a song while its card is open, then **Accept all sure fixes**. | The locked song isn't changed. |
| X4 | Apply cards, undo entries and answer missing songs **during a run**. | All are kept. |
| X5 | Edit a tag by hand during a run, before the run reaches that song. | Your value stays. |
| X6 | Apply, undo, apply and undo the same card. | The file ends exactly as it began. |
| X7 | Press the same button twice quickly, for every button that changes something. | It happens once, with no error. |
| X8 | Download 5 songs during a run. | Both finish. |
| X9 | End only the test backend (its process id is in `lh\profile-dev\logs\backend.pid`; check its path first) and press buttons. | The page says it can't reach it, then recovers when it is back. |
| X10 | Change the page's order of work: Locked first, Duplicates before a run, History during one. | No blank page, no old data left on screen. |

## W. Look

| ID | Do | Expect |
| --- | --- | --- |
| W1 | Every tab at 900, 1280 and 1920 px wide, and at a low height. | Nothing is cut off or overlaps; no sideways scrollbar. |
| W2 | Every tab in a light theme, then dark again. | All text, icons, red and green are readable. |
| W3 | Go through the page with the keyboard only: Tab, Enter, Space, Escape. | Every button can be reached, and you see where you are. |
| W4 | Open each menu, then click the page, another tab, the sidebar and the empty part of the top bar. | It closes every time. |
| W5 | Arabic and Hebrew names on every tab. | Read in the right direction, and the marks around them stay in place. |
| W6 | Spacing on every tab: rows, lines, titles and buttons. | The same everywhere. Write down what looks off, with a screenshot. |

## E. The end

| ID | Do | Expect |
| --- | --- | --- |
| E1 | Compare `Music\mubox` with the list from S1, and `git status -s` and `git rev-parse HEAD` of both project folders. | Nothing in `Music\mubox` changed. If the user worked meanwhile, say which differences aren't yours. |
| E2 | Close the test app with its window. Keep the screenshots of the fails and the report. Ask before deleting the `lh` folder. | The user may want to look at it. |

## Report

Save it as `report.md` in your temp folder, together with the screenshots, and send both to the user. Send a short update after each part; don't wait until the end. **Report everything**, also small things and things you only suspect. Never write "pass" for a step you didn't do or see.

```
Library Health full test: <date>, player <commit + uncommitted>, backend <commit + uncommitted>
Songs: <how many, how many copied / downloaded / made by hand>, languages: <list>

In short: <3 to 5 sentences: does it work, what is worst>

FAIL (worst first):
- <ID> <what you did> → <what happened> / <what should happen>
  Song: <title, language, format>. Every time? <yes / n of m>. Screenshot: <file>. Log: <line>
WRONG MATCHES:
- <song>: <what the cleanup said> / <what is right, with source>
LOOKS OFF:
- <tab>: <what> (screenshot: <file>)
PASS: S1 S2 ...
SKIPPED:
- <ID>: <why>
IDEAS: <what was confusing or slow>
```
