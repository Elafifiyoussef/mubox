# Plan: knowing exactly which song it is

Status: proposed 2026-12-27, not started. Goal set by the user: at least 80% right, covers marked, no repeated work.
It comes before the listening data (`PLAN-listening-data.md`), which needs correct names.

## 1. Result of the test

Measured on the 573 songs of the test app. 200 random songs that were not used to tune the prototype were graded by
hand. "Right" means: clean song name, right artist, and marked as a cover when it is one.

| | Right |
|---|---|
| Today, if every suggestion is accepted | 94 of 200 (47%) |
| Prototype, all songs | 151 of 200 (76%) |
| Prototype, only the songs it is sure about (155 of 200) | 135 of 155 (87%) |
| Prototype with AcoustID | 160 of 200 (80%), see below |

- Of the 20 wrong "sure" answers, 14 have the right song name and only the wrong artist (the composer instead of the
  singer, or another spelling). The name and cover mark alone are right in 149 of 155 (96%).
- "Sure" covers 390 of the 474 open cards. About 84 would be left to look at.
- **Today does not count the cover mark:** it had no such rule. With it, today scores a little lower.
- **AcoustID** (tested 2026-12-27 with a working key): it names 116 of the 200 songs (58%), knows the sound of 33 more
  without a name, and doesn't know 51. At least 9 of the 116 names are wrong, 6 of them because a cover and its original
  use the same music. Added to the prototype it repaired 12 answers and broke 3. Its rule was made on these same 200
  songs, so the 80% must be confirmed on new ones.
- **Today's mubox with the working key** ("Check every song again" in the test app, 2026-12-27, automatic fixes on): 572
  songs checked, 323 changed, 0 errors, and open cards went from 458 to 225. Of the 24 covers it changed, 3 got the
  original's values: `ロキ` by 犬山たまき×しぐれうい (artist みきとP), `お気に召すまま` by Kiichan (Eve's album `文化`, with its
  picture, date and track) and `秒針を噛む` by 天音かなた (album `潜潜話`). Two other songs are wrong: `Ghost Town` by Veorra &
  The Tech Thieves (a country album from 2010) and `Giants` by V O E (artist Marcus Arch). All were written with a score
  of 90 or more. Use these five as test cases. No cover got "(Cover)", and `ノンブレス・オブリージュ` lost its `歌ってみた`.
- Not tested yet: the AI reader on the songs that are left.

## 2. Why it is wrong today

1. **Every card came from a text search.** AcoustID, the only source that listens to the sound, never worked: the key was
   refused for 312 cards and missing for 162.
2. **The clean name is found but hidden.** 69 of 270 sure matches keep a messy name such as `【Ado】うっせぇわ` and the card
   doesn't show `うっせぇわ`. `pipeline._guarded` stops 60 of them (it protects text in brackets), the version check in
   `matcher.proposals` the other 9 ("(PTSD Version)").
3. **Duplicates are compared by name.** The finder listed 0 duplicates. By sound there are 4 pairs it missed.
4. **A song credited to several artists keeps the channel's name** ("Pagoda" by "Diversity"), even when the channel is
   not one of them.
5. **A new key changes nothing by itself.** A normal run skips songs it already looked at, also those AcoustID refused, so
   it checks 0 songs and the cards go on saying "refused". Only "Check every song again" or Recheck helps.

## 3. The solution: ask by video id first, search last

Each source below answers for the exact YouTube video, so there is nothing to guess.

| Source | Songs known (of 573) | Gives |
|---|---|---|
| VocaDB, UtaiteDB, TouhouDB (`/api/songs/byPv`) | 301 | name, singers, producers, albums, **original / cover / remix, and which original** |
| YouTube art track (already stored) | 133 | official name, artist, album |
| YouTube "Music in this video" | 121 | the song YouTube recognised by its sound; for a cover, the original |
| YouTube Music official video | 230 | official name and artist |
| MusicBrainz, by the video's address | 95 | the recording |
| **At least one of them** | **486 (85%)** | |

111 of the 169 cards that say "no match" today are known by at least one of the exact sources.

Order: video id sources, then AcoustID, then today's search, then the AI reader, then you.

### Rules

- **Two sources that agree, or one of the databases with the video itself: sure.** Anything else goes to review.
- No source is trusted alone when it names another version. YouTube Music calls Ado's `踊` a live version, and names the
  wrong song for one cover.
- "Music in this video" can name a sampled song. It is only sure when that name is also in the video's title.
- **A cover is checked for sound matches too.** `coversong.py` leaves fingerprint matches out ("about the sound itself"),
  but AcoustID gives the original for covers sung over the same music (`恋愛サーキュレーション` by ＊なみりん comes back as
  花澤香菜). For a cover, AcoustID only counts when it names the one who sings.
- Ask YouTube Music in the artist's language, or names come back translated ("インフェクテッド・マッシュルーム").

## 4. Names

- **Cover:** `フォニイ (Cover)`, artist = who sings it. The original song and its artist are saved too and shown in the
  song's details.
- It is a cover when a database says so and the uploader isn't the original artist, when the title says so, or when it
  has the same music as a song by somebody else in the library (section 5).
- A new version by the original artist ("self cover") is not marked.
- Remix and sped-up versions keep their mark: `escape (picco Remix)`, `Believer (Nightcore)`.
- One artist has one spelling, whatever script the source uses ("Sanso Nakamura" is `中村さんそ`).

## 5. Duplicates, covers and albums

mubox already makes a sound fingerprint (Chromaprint) of each file. Comparing all 573 with each other takes 3 seconds.
The number is the share of bits that differ:

| Difference | Meaning | Example |
|---|---|---|
| under 0.12 | same recording | `わがままが言い足りない` and `Wagamama ga iitarinai` |
| 0.12 to 0.33 | same music, another voice or version | `フォニイ` and its three covers |
| over 0.33 | different songs | |

- Between 0.10 and 0.16, and between 0.29 and 0.37, there was no pair at all, so the limits are safe on this library.
- It must run without an AcoustID key too: today 180 songs have no fingerprint.
- A duplicate you dismissed stays dismissed.
- Limits: it can't see a cover played on other instruments, and it hears only the first 2 minutes.

**Albums** are joined by the album's id in the database, not by its name. Today `中村さんそと夢の続きで` and
`yume no tuduki` are two albums, and 10 of 13 songs of *Post-Traumatic Stress Disorder* have no album. 29 of 50 albums
are not together, but some of those are live or best-of albums where that is correct: a song stays on its first album.

## 6. A memory for every song

Reading the code: after a delete, mubox keeps the video's title, artist, album, track and date. Genre, singers, album
artist, cover, ISRC and MusicBrainz ids are only in the file and are lost, and the song is checked again from zero.

New table `song_identity`, one row per video id, never deleted with the song:

| Saved | Why |
|---|---|
| all final values, cover included | written into the file at once on a new download |
| where each came from, and if you confirmed it | your answers always win |
| ids: VocaDB, MusicBrainz, ISRC, album | duplicates, albums, listening data |
| the original song, for a cover | "(Cover)" and the details |
| the sound fingerprint | knows the song again from **another** upload |

- **Same video downloaded again:** everything is written back, no check, no card.
- **Another upload of the same recording:** it takes the saved values, and duplicates shows both if both are there.
- **Check again** in the song's right-click menu is the only thing that starts over.
- Listening data points to this row, so a new name never breaks the history.

## 7. AcoustID needs two keys from 1 January 2027

Their page (acoustid.org/webservice) says:

- the **application key** belongs to the app and is shipped with it. The user registered one on 2026-12-27; it works;
- the **user key** belongs to the person. From 1 January 2027 a lookup without it is refused (error 21).

So: ship that application key with mubox, and make the setting ask for the *user* key. **Without this change AcoustID stops
working on 1 January 2027**, also with the working key of today. The setting checks the key when it is pasted, songs that
were refused are looked at again after a new key, and a refused key shows one clear message at the top of Library Health, not on 312 cards. The
service is free for non-commercial use only, 3 requests per second for each user.

## 8. AI

- **AI that listens:** that is what AcoustID and YouTube's recognition do, for free. AudD does it too, for $5 per 1,000
  songs. Not needed now.
- **AI that finds covers** (Sony's CLEWS, open source): compares two recordings, it can't name a song. Not tested. Only
  worth it for covers with other instruments.
- **AI that reads titles** (Qwen3.5 4B, on the PC, 2.7 GB, optional): for the songs no source knows, mostly game music,
  Nightcore and small channels. It got 94 of 105 titles right on 2026-12-22, rules alone 72. Its answers go to review.

## 9. Build order

| Step | What | Done when |
|---|---|---|
| 1 | Clean names are shown (section 2, points 2 and 4) | the 69 cards show the clean name |
| 2 | Video id sources, sure or review, covers marked | the 200 graded songs: at least 80% right, sure ones at least 90% |
| 3 | AcoustID with both keys | songs are recognised by sound in the test app |
| 4 | Duplicates, covers and albums by sound and id | the 4 missed pairs are listed, dismissed ones are not |
| 5 | Song memory | delete and download again: no card, same tags |
| 6 | AI reader for what is left | better than the rules on those songs |

Then one new run on the test app. The 474 cards are made again from the better answers; answers already given stay.

**Limits to respect:** VocaDB asks for saved answers and bans "thousands per day". One lookup per song, kept for good, at
most 500 a day per site. The data of all three sites is CC BY (https://wiki.vocadb.net/docs/license; UtaiteDB's License
link opens the same page), and their public API may be used with saved answers, an own user agent and fewer than
thousands of requests a day, which mubox does. The credit is shown on the review card (the site's name, linked to the
entry) and in Settings at the sources.

## 10. Test material

`C:\Users\Phos10\mubox-test\identity-test`: the prototype, all saved answers, and which of the 200 songs were wrong. It
can be run again without asking any site.
