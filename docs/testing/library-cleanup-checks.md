# Library cleanup: checks in the real app before 2.0

What the automated tests can't show: the player's screens, Navidrome, and timing on a real library. Each check names the fix it covers (numbers from the "fix list before 2.0"). Steps marked ⚠ change files in the library: use a copy of the library, or ask Phos first.

Branches: `feat/library-cleanup` in both repos. Start from a build of both.

## Before 2.0 (Part 1)

1. **A hand edit made during a run is kept** ⚠
    - Library Health > **Check every song again**. While the progress bar moves, open Edit Metadata on a song the run hasn't reached and change its Artist.
    - When the run ends: the song still has your artist, in the library and in the file (Edit Metadata again), and **Locked** lists the field as edited by hand. History shows no artist change for that song from this run.
2. **"(Live)" and other version text stay in titles** ⚠
    - After a run, the "(Live)", "(PTSD Version)" and "(CD-R Version)" songs keep their full titles, in the library and in History (no title change). A title with "(Official Video)" still loses it.
3. **A song downloaded again gets no "outside" locks** ⚠
    - Delete a song the cleanup already fixed, empty it from the trash, download it again, then **Run now**.
    - **Locked** shows no "changed in another app" lines for it, and its album artist, genre, cover and ids are back.
4. **A source that is down**
    - Turn the PC's network off, **Run now** with a new song in the library, turn the network back on.
    - The last-run line at the end of the tab bar ends with "· 1 to try again"; its hover text names MusicBrainz (and AcoustID) as not answering and says the song will be looked at again. A toast names each source.
    - **Run now** again: the song is looked at (1 checked) and fixed.
    - Card **Recheck** works again 10 minutes after a source paused, without a new run.
5. **Accept all sure fixes** ⚠
    - With cards open, lock one field of a card's song (Edit Metadata), then **Accept all sure fixes**: that field stays on the card. A genre card that says "has genre" stays too.
    - A cover that can't be downloaded gives a warning toast and stays on its card.
6. **Listening history keeps where a song stopped**
    - Settings > Keep listening history on. Play a song to the end; play another and skip at about 60 s; play one, seek back to 0 after a while, then skip after 5 s; play one with repeat one for two rounds.
    - Settings > **Export**: the first is "complete", the second a "skip" at about 60, the third a "skip" at about 5, the repeat-one song has a "complete" after its first round. No two plays of one song in the same second.
7. **The first run of 2.0 writes nothing until you answer** ⚠
    - On a fresh profile (or after removing `cleanup_settings` from the database), start the app. The daily run makes cards and changes no file (History is empty).
    - When it ends, a dialog asks "Apply sure fixes on their own?" once. Until you answer, a download's album fix only makes a card. **Apply them** turns Settings > Apply sure fixes on their own on; **Let me review them** leaves it off. The dialog never comes back.
    - A profile that already had the setting chosen gets no dialog and keeps its value.

## After Part 1 (Part 2)

8. **A song found through an album** (no fixed steps: needs an album where one song is matched only by name). Its card shows "found through its album" with a score no higher than the song that chose the album.
9. **Possible duplicates**: Duplicates lists "morning lie (feat. てんひなた)" and "ごめんね、好きで" as "Maybe the same song (same name and length, or a remaster)". No remix or "(PTSD Version)" is listed with its original.
10. **Undo on an old History row** ⚠: change one field in two runs (for example a genre, by unlocking it between runs). Undo on the older run's row says a newer change came after it, and the newest change stays.
11. **Cards of trashed songs** ⚠: move a song with an open card to the trash: the card and its count go. Restore it: the card comes back. An album card whose songs can't be written (a file open in another program) stays open with those songs after **Apply**.
12. **No invisible changes**: no card offers a title that differs only by a dash, a quote, a space or full-width letters, and the To review filter has no "Invisible fixes".
13. **Plays and stars** ⚠: during a run, unstar a song the run will change and take it off a playlist. After the run, it is still unstarred and off the playlist.

## Small (Part 3)

- The progress bar moves while the first folder is looked up, not only after it.
- Applying a cover by a link to a web page says the link isn't a picture, and the cover stays on its card.
- With the app's folder watcher off (or a server without one), Navidrome shows a change from Apply, Undo or a download's album fix within about a minute.
- During a run on a large library, Library Health stays responsive while the progress polls.
