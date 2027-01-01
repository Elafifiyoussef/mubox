# Library cleanup: checks in the real app before 2.0

What the automated tests can't show: the player's screens, Navidrome, and timing on a real library. Each check names the fix it covers (numbers from the "fix list before 2.0"). Steps marked ⚠ change files in the library: use a copy of the library, or ask Phos first.

Branches: `feat/library-cleanup` in both repos. Start from a build of both.

## Before 2.0 (Part 1)

1. **A hand edit made during a run is kept** ⚠
    - Library Health > **Check every song again**. While the circle at the end of the tabs fills up, open Edit Metadata on a song the run hasn't reached and change its Artist.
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
    - Settings > General > Listening history on. Play a song to the end; play another and skip at about 60 s; play one, seek back to 0 after a while, then skip after 5 s; play one with repeat one for two rounds.
    - Settings > **Export**: the first is "complete", the second a "skip" at about 60, the third a "skip" at about 5, the repeat-one song has a "complete" after its first round. No two plays of one song in the same second.
7. **The first run of 2.0 writes nothing until you answer** ⚠
    - On a fresh profile (or after removing `cleanup_settings` from the database), start the app. The daily run makes cards and changes no file (History is empty).
    - When it ends, a dialog asks "Apply sure fixes on their own?" once. Until you answer, a download's album fix only makes a card. **Apply them** turns Settings > Apply sure fixes on their own on; **Let me review them** leaves it off. The dialog never comes back.
    - A profile that already had the setting chosen gets no dialog and keeps its value.

## After Part 1 (Part 2)

8. **A song found through an album** (no fixed steps: needs an album where one song is matched only by name). Its card shows "found through its album" with a score no higher than the song that chose the album.
9. **Possible duplicates**: Duplicates lists "morning lie (feat. てんひなた)" and "ごめんね、好きで" as "Maybe the same song (same name and length, or a remaster)" while one of the two has no match (since the rework, two songs that both have a match are never "possible"). No remix or "(PTSD Version)" is listed with its original.
10. **Undo on an old History row** ⚠: change one field in two runs (for example a genre, by unlocking it between runs). Undo on the older run's row says a newer change came after it, and the newest change stays.
11. **Cards of trashed songs** ⚠: move a song with an open card to the trash: the card and its count go. Restore it: the card comes back. An album card whose songs can't be written (a file open in another program) stays open with those songs after **Apply**.
12. **No invisible changes**: no card offers a title that differs only by a dash, a quote, a space or full-width letters.
13. **Plays and stars** ⚠: during a run, unstar a song the run will change and take it off a playlist. After the run, it is still unstarred and off the playlist.

## Small (Part 3)

- The run's circle fills up while the first folder is looked up, not only after it.
- Applying a cover by a link to a web page says the link isn't a picture, and the cover stays on its card.
- With the app's folder watcher off (or a server without one), Navidrome shows a change from Apply, Undo or a download's album fix within about a minute.
- During a run on a large library, Library Health stays responsive while the progress polls.

## Rework: real artists and whole albums (backend ADR-0014)

The first run after updating looks at every song again (it takes a while on a large library). Use a copy of the library for the ⚠ steps, with Settings > Apply sure fixes on their own as you normally have it, and note which songs change.

14. **Real artists** ⚠
    - After the run, songs from "鬱P / Utsu-P", "YUKIYANAGI - Topic", "中村さんそ, Toccoyaki" and "ButteryandBubbly" have a MusicBrainz match where one exists (their card or History shows "matched by name" or "found on its album"), and their artist is the real one, not the channel.
    - A voice synth (初音ミク, 重音テト, GUMI ...) is never written as the artist when the title or credit names a producer; it shows in Artists (ARTISTS) on the card.
    - A "picco" song goes to the Vocaloid producer, not the German DJ. If a card says "several artists are called ...", nothing about that song was applied on its own.
15. **Titles read from YouTube**: a song MusicBrainz still doesn't know gets a card with a note that the values are read from its YouTube title. Check a few of the cases from the rework list on real cards (Sky Burial (CD-R Version), Flower/初音ミク, アベリア / 初音ミク - Aliey:S, Hanatan - WAVE). Nothing from these cards is written until you apply it, and "(PTSD Version)" is never left out of an offered title.
16. **Whole albums** ⚠
    - GREATEST SHITS: all 21 songs get the release, with track numbers 1 to 21.
    - 中村さんそはまだ足りない and 中村さんそと夢の続きで: every song of their YouTube album gets the release, and the titles become the release's own (Japanese) titles.
    - Keep Nakamura Sanso a Secret: nothing is written; one album card says only the lengths fit and shows each song next to tracks 1, 3, 4 and 8 of 中村さんそを秘密にしてて.
    - Doroamachu ends on どろあまちゅ♡ on 中村さんそがわからない, not on ふわふわ on the EP.
    - The two 観覧車から見つけてね songs end as tracks 4 and 5 of 中村さんそに触れないで, the one with "(feat. てんひなた)" as the track that credits てんひなた (or both wait on a card if the credits can't tell).
    - The "(CD-R Version)" songs end on DIARRHEA or CD-R as their description says.
17. **A song stays on its YouTube album's release** ⚠
    - Nakamura Sanso ni Miserarete: its songs end on 中村さんそに魅せられて, with album artist 中村さんそ (not Various Artists) and no compilation mark.
    - Download one more song of that album, alone: it joins 中村さんそに魅せられて, not an older EP.
    - Library Health > Duplicates lists no song only because its recording is also on another album.
18. **Repair** ⚠
    - The Repair tab appears with "sweety girl" and "in the gravity" (moved to an EP by the old cleanup), each saying where it would go back to. Nothing changed for them yet.
    - **Leave it** on one: it leaves the list and stays where it is. **Move them back** on the rest: they are on 中村さんそに魅せられて; History has one "Repair" entry, and undoing it puts them back on the EP. A field you edited by hand or locked is left as it is.
19. **Album names**: Settings > Library cleanup > Album names > Romanized, then **Check every song again** ⚠: albums with an official Latin name (or a Latin YouTube album name) get it, the same name for every song of an album. Searching the library by the other name still finds the album. Back to Original restores the original names at the next run.
20. **Uploader rules**
    - Library Health > Uploaders lists a suggested rule when several songs of one uploader turned out to be by one other artist. **Don't suggest it again** removes it for good.
    - **Add a rule…** for an uploader ("Songs from this uploader are by ..."): its songs are looked at again and new cards wait in To review; locked songs get none. Change the rule, then remove it: each time a toast says how many songs are looked at again.
21. **Choosing a release on a card** ⚠
    - A song card lists the releases that have the song (name, type, year, track). **Use this release** on another one: album, track, year, cover and ids change together (Edit Metadata and the cover show it), and **Locked** lists the album as yours.
    - **Find another artist or release…**: find an artist, pick one of their releases, or search a release by name, then **Use this release**. A release with no track that fits the song says so.
22. **Missing songs**: Missing info starts with the matched albums you don't have every track of; open one to see its songs, each with a button that looks it up on YouTube. 中村さんそと夢の続きで lists 誰にも言えないけど and says you have it as "can not tell anyone"; clicking it opens that song.
    - Download one of the missing songs: without a new run it leaves the list within a minute or so, and the album's count goes up.
    - **I have it…** on another one, pick a song: it leaves the list, no file changes and History has no entry. Move that song to trash: the track is listed again. **Undo answers** lists every answered track again.
23. **One song that is no duplicate**: in a Duplicates group of three, **Not a duplicate** on one song: the other two stay listed, also after a run. The lock on a song opens **Locked** with that song's lock marked.

## Fixes after the real-library test (backend ADR-0014, decision 9)

Run the cleanup again on the same copy of the library, with **Check every song again** ⚠.

24. **The album track wins** ⚠: songs of a matched YouTube album take the track's recording. 19 or more of the 21 GREATEST SHITS songs are applied on their own (score 90 in History, not 60). オトナのオモチャ (feat. Kagamine Rin), 害虫 and 食事 have the Kagamine Rin recording, not 赤飯's. 観覧車から見つけてね (feat. てんひなた) is track 4 and the plain one track 5.
25. **No match goes missing**: every song the run matched either changed, has a card, or needed nothing. A weak match has a card that says it isn't a close fit. Songs with a match but no card and no change should be close to 0 (it was 23).
26. **Upload labels** ⚠: the "(PTSD Version)" and "(CD-R Version)" Utsu-P songs score 90 on their album, not 30, and keep the label in their title. A live, remix or instrumental song still waits on a card.
27. **Singers**: グレてるの feat.可不 matches "picco × 中村さんそ ft. 可不", not the "ft. 中村さんそ" one. Anniv. (feat. 初音ミク) doesn't become the 巡音ルカ version on BRIGHTNESS; when only another singer's recording exists, the song waits on a card.
28. **A busy MusicBrainz**: the run doesn't stop for 10 minutes at a time when MusicBrainz is busy. In the backend log, busy answers wait a few seconds and go on; "paused for this run" shows only after a long time with no answer at all.
29. **Songs the title search missed**: "U & Me", Black Showtime, CMYK, 展示中毒, でまかせなシンフォニー and 유령열차 have a match (or a card with one).
30. **Titles read from YouTube**: on cards of songs MusicBrainz doesn't know, "WHITE & BLUE - z²" by z² reads as WHITE & BLUE by z²; YOASOBI「アイドル」 as アイドル by YOASOBI; 「ねぇ、チャッピー。」/ 初音ミク & 重音テト as ねぇ、チャッピー。 with the two singers; "MI-MI (秘密) / あたたかい水族館 - feat.ノア.カナ.ミオ" as MI-MI by あたたかい水族館, never "feat.…" as a name.
31. **What gets written** ⚠: "UNIVERCE / 初音ミク & 音街ウナ" becomes UNIVERCE; a 【Original/Tagalog】 bracket can go. History lists no row with Album source alone, and no song with a score of 60 got an album source. グレてるの's Artists has 中村さんそ once. Every Utsu-P album has album artist 鬱P and every あたたかい水族館 album the same spelling.
