# Plan: listening data

Status: proposed 2026-12-27, not started. This is Update 2 of the Mubox roadmap. It replaces the small first version
that is on `beta/2.0` today.

## 1. The goal

mubox keeps a correct, private history of what each person listens to, detailed enough for:

- **Stats now:** listening time, top songs, artists and albums, by any period.
- **Update 3 later:** recommendations and smart playlists such as "forgotten favourites" or "never skipped".

Three rules guide every choice below:

1. **Store facts, not opinions.** We store "heard 0:00 to 0:22, then you pressed Next". We never store "skipped". What
   counts as a skip is worked out when reading, so the rule can change later and old data still works.
2. **Never lose a play.** Not when the app closes, crashes, or the backend is down.
3. **Never invent a play.** A song that did not sound is not in the history.

## 2. What exists today

| Part | Where | State |
|---|---|---|
| Tracker (decides play, skip, complete) | player, `mubox/lib/listening.ts` | works for simple cases, wrong for others |
| Hook that feeds it | player, `mubox/hooks/use-listening-log.ts` | sends each event once, a failed one is lost |
| Table `listening_events` | backend, `cleanup/db.py` | no user; `context` and `session` are always empty |
| Save, summary, clear, export | backend, `cleanup/listening.py` | mixes all users together |
| Switch, Export, Clear | Settings > General > Library cleanup | admins only |
| Stats page | none | missing |

It was never released: 1.3.0 does not have it. So we can replace it without converting anyone's data.

### What is wrong with it

Checked on 2026-12-27 by replaying cases through the current tracker, and by comparing the test app's log with
Navidrome's own. **Navidrome counted 8 plays; mubox logged none of them as finished.**

| # | What you do | What mubox logs today | Cause |
|---|---|---|---|
| 1 | Play the last song of the queue to its end (one-song queue) | skipped at 0 seconds | the player resets the position to 0 before the song is closed |
| 2 | Play one song again and again (repeat all, or press play again) | one play in total | the queue entry is the same, so no "song changed" arrives |
| 3 | Let a queue of several songs end | an extra play of the first song, which never sounded | the player goes back to song 1 and stops |
| 4 | Jump to the last seconds, then Next | complete | it looks at the position, not at what was heard |
| 5 | Hear 150 seconds, go back to the start, then Next | skipped at 5 seconds | the first 150 seconds are forgotten |
| 6 | Close the app during a song | a play with no ending | nothing saves the open song |
| 7 | Press Next quickly several times | events in the wrong order | the time is set when the backend receives it |
| 8 | Backend not reachable | the event is lost | sent once, never kept |

## 3. The new design in short

```
player                                   backend                         reading
------                                   -------                         -------
tracker  -> one record per play          listening_plays                 stats page
actions  -> likes, queue adds...   --->  listening_actions        --->   export
            kept on disk until           listening_songs                 signals for Update 3
            the backend confirms         + plays from Navidrome
```

The first plan had a stream of small events (play, pause, skip, finished). This plan stores **one record per play**
instead, plus a small list of actions. It holds the same facts, pauses and jumps included, but it cannot end up with a
play without an ending, and it can be sent twice without counting twice.

## 4. What is recorded

### 4.1 One record per play (`listening_plays`)

| Field | Example | Why |
|---|---|---|
| `id` | a random id made by the player | sending it twice changes nothing |
| `user_id` | Navidrome's user id | each person has their own history |
| `song_id` | Navidrome's song id | which song |
| `started_at`, `ended_at` | exact times, from the player's clock | order, sessions |
| `tz_min` | 60 | the local hour, for "what I play in the evening" |
| `duration` | 228 | song length in seconds |
| `listened` | 171 | seconds that really played, repeats included, jumps excluded |
| `ranges` | `[[0,62],[90,199]]` | which parts were heard; shows replayed or avoided parts |
| `start_pos`, `end_pos` | 0, 199 | where it started and stopped |
| `pauses`, `paused` | 2, 35 | how often and how many seconds |
| `speed` | 1 | playback speed |
| `start_reason` | see 4.2 | did you choose it, or did it just come next? |
| `end_reason` | see 4.2 | did it finish, or did you leave? |
| `source_type`, `source_id`, `source_name` | `playlist`, `abc`, "Night" | where it was played from |
| `queued_as` | `now`, `next`, `last`, `shuffle` | "Play next" shows real interest |
| `shuffle`, `repeat` | 1, `none` | a skip on shuffle means less |
| `output` | `local`, `dlna`, `jukebox` | where the sound went |
| `device` | a random id per installation | tells the PC from the web player |
| `continues` | id of an earlier play | a song resumed after a restart counts once |
| `origin` | `mubox` or `navidrome` | recorded by us, or imported (section 7) |
| `app` | 2.0.0 | to find a bug of one version later |

Sessions need no field: a new session begins after 30 minutes without music, which the start and end times already show.

### 4.2 Why it started, why it ended

| `start_reason` | Meaning |
|---|---|
| `picked` | you clicked this song |
| `started` | first song of an album, playlist or list you started |
| `auto` | it came after the previous song by itself |
| `next`, `previous` | you pressed Next or Previous |
| `repeat` | the same song again, by repeat or pressing play again |
| `restart` | you went back to the start after more than 10 seconds |
| `resumed` | it went on after an app restart or a long pause |

| `end_reason` | Meaning |
|---|---|
| `finished` | played to its end (crossfade counts as the end) |
| `next`, `previous`, `picked_other` | you left it |
| `restart` | you started it over |
| `stopped`, `queue_cleared` | you stopped the music |
| `paused_long` | paused for more than 30 minutes |
| `app_closed` | the app closed or crashed |
| `error` | it stopped before its end by itself, for example a broken file |

### 4.3 Where a song was played from

`source_type` is one of: `album`, `artist`, `playlist`, `genre`, `folder`, `songs` (the Tracks page), `favorites`,
`search`, `home`, `radio` (song, album or artist radio), `autodj`, `remote`, `queue`, `unknown`.

### 4.4 Actions (`listening_actions`)

Things you do on purpose, each with its time, the item, and the play that was on:

| Action | Recorded when |
|---|---|
| `favorite`, `unfavorite` | song, album or artist |
| `rating` | with the new value |
| `playlist_add`, `playlist_remove` | with the playlist |
| `queue_next`, `queue_last` | added to the queue by you, not by Auto DJ |
| `volume_up` | raised by 10 or more during a song, once per song |

### 4.5 Song details (`listening_songs`)

One row per song: Navidrome id, mubox track id, title, artists, album, album artist, genres, year, length, and when it
was last refreshed. It is updated at each play and when the stats are opened, so:

- after Library Health corrects a name, the stats show the corrected name;
- a deleted song still has its name in the history.

### 4.6 Never recorded

Private mode, radio stations, podcasts and audiobooks, sample songs, songs of another server, and search words. The
player sends a song's path so the backend can find its track id (6.1); the path itself is not saved.

### 4.7 Size

About 500 bytes per play. 100 songs a day is roughly 18 MB a year, so everything is kept and nothing is summarised away.

## 5. How the player records

### 5.1 Tracker: `mubox/lib/listening.ts`, rewritten

It stays free of imports, so it can be tested without the app.

1. **A play opens at the first second that really sounds**, not when the song is shown. (fixes 3)
2. **Listened time** adds up small steps of the position while playing. A step above 5 seconds is a jump and is not
   counted. This is the method Feishin's scrobbling already uses. (fixes 4)
3. **A reset to 0 never overwrites the last real position.** (fixes 1)
4. **A new round of the same queue entry is a new play**, found by "repeated", or by the position falling to 0 with no
   seek. (fixes 2)
5. **Going back to the start after 10 seconds** closes the play as `restart` and opens a new one. (fixes 5)
6. **The end reason is read just after the change.** The player changes the song first and announces "Next" or
   "Previous" right after, so the tracker waits for that. No announcement means it moved on by itself: `finished` when
   it was near the end (crossfade length plus 5 seconds), else `error`.
7. **The queue ends, or you stop:** the "stopped" signal closes the play with its last real position. Near the end it
   is `finished`, else `stopped`. This matters with the mpv player, which says "stopped" just before "song ended".
8. **A pause over 30 minutes** closes the play. Going on opens a new one that `continues` it.
9. **A play is dropped** when less than 1 second sounded.

### 5.2 Where a song came from: a tag on the queue entry

The player already marks each queued song with its playlist (`_contextPlaylistId`). We add one more mark the same way,
`_playSource`: type, id, name, how it was queued, and whether this very song was clicked.

- **Set in one file**, `player-context.tsx`, which every "play" and "add to queue" goes through.
- Albums, artists, genres, folders and playlists are known there already.
- For lists of songs it reads the current page's address, as it does for playlists today.
- Only the callers the address can't explain pass it themselves: Auto DJ, the three radio actions, the search window,
  the home page rows and the remote control.
- It is saved with the queue, so it survives a restart.

### 5.3 Outbox: `mubox/lib/listening-outbox.ts`, new

1. A finished play or action is written to local storage first (`store_mubox_listening`).
2. It is sent in groups of up to 100, and removed only when the backend confirms. (fixes 8)
3. When sending fails it is tried again at the next play, every minute, and at app start.
4. Each entry remembers its server and user, and is only sent to them.
5. The open play is saved every 10 seconds. At the next start, a play left open is closed as `app_closed` with its last
   saved time. No work is needed while the app quits, which is important because the backend is stopped then. (fixes 6)
   Closing and quitting were tested. After a forced end (Task Manager, power cut) the last minute or so can be missing,
   because Chromium writes local storage to disk with a delay.
6. If the queue goes on with that song, the new play `continues` it.
7. Times come from the player, so the order is always right. (fixes 7)
8. At most 2,000 entries wait; after that the oldest go, with a line in the log.

Sample mode answers `/listening` calls itself, except the old address. The new recording addresses must be added to its
pass list (`sample-api.ts`), or plays disappear while sample data is on.

## 6. How the backend stores

A new package `app/listening/` (it is not part of the cleanup): `db.py`, `plays.py`, `stats.py`, `importer.py`,
`routes.py`. The old `cleanup/listening.py`, its routes and its table are removed. The decision is written down as
ADR-0015.

### 6.1 Same song, new id

The history groups by mubox's own track id when there is one, else by Navidrome's id. So plays stay together when:

- Navidrome gives a file a new id;
- a song is in two albums (two files, one track, ADR-0006);
- you delete a song and download the same video again.

When you remove a duplicate in Library Health and exactly one song of the group stays, the removed one's plays count for
the one kept. Restoring it from the trash undoes that.

The track id is looked up from the song's path with `store.resolve_paths`, which only reads. `/tracks/resolve` is not
used, because it also adds unknown files to mubox.

### 6.2 Addresses

| Method | Address | Does |
|---|---|---|
| `POST` | `/listening/batch` | saves `{plays, actions, songs}`; answers with the saved ids and the refused ones with a reason |
| `GET` | `/listening/summary?from=&to=` | totals: time, plays, songs, artists |
| `GET` | `/listening/top?kind=song\|artist\|album&from=&to=&limit=` | most played |
| `GET` | `/listening/timeline?by=day\|month\|hour&from=&to=` | listening time over time |
| `GET` | `/listening/history?before=&limit=` | the list of plays, newest first |
| `DELETE` | `/listening/plays/{id}` | removes one play |
| `DELETE` | `/listening?from=&to=` | clears a period or everything |
| `GET` | `/listening/export?format=csv\|json` | everything of yours |
| `GET` `PUT` | `/listening/settings` | your own on/off switch |
| `GET` | `/listening/signals?ids=` | per song: plays, full plays, skips, replays, last played (for Update 3) |

**Every address works on the caller's own data only.** An admin does not see other people's history.

## 7. Plays from before, and from other devices

Navidrome keeps a dated list of counted plays per user (its `scrobbles` table), also from phone apps that use the same
Navidrome account. We can bring them in:

- **How:** the local app tells the backend where Navidrome's database is (new variable `NAVIDROME_DB`). The backend opens
  it read-only, at start and once a day, and takes the plays it has not seen yet. They get `origin: navidrome`.
- **No double counting:** a Navidrome play is skipped when mubox has a play of the same song and user from 5 seconds
  before its start to 60 seconds after its end.
- **False plays:** Library Health can give back lost play counts by sending many plays at once. Plays of one song closer
  together than half its length count as one.
- **Your choices win:** nothing is imported from a time when your switch was off, or from before you pressed Clear.
- **Limits:** these plays have only a time, no length or ending. They count as plays, never as skips or full plays, and
  the listening time shows them as an estimate.
- **Safety:** if the table looks different after a Navidrome update, the import stops with a line in the log. Everything
  else goes on.
- A mubox on a server (Docker) has no access to that file unless it is mounted. Without it there is no import.

## 8. What the data means

These rules live in one backend file (`stats.py`) and are applied when reading.

| Name | Rule |
|---|---|
| Passed over | less than 3 seconds heard; ignored everywhere |
| Play | at least 30 seconds, or half of the song if that is less |
| Skip | you left it (`next`, `previous`, `picked_other`) before 30 seconds, or before a quarter of a song under 2 minutes |
| Full play | at least 80% of the song's parts heard |
| Replay | the same song again within 30 minutes |
| Session | music without a break of 30 minutes |

Closing the app or stopping the music early is never a skip.

Navidrome's own play count can be lower: with the default settings the player reports a play only after 75% of the song or
4 minutes. The page says so in a short note.

## 9. Settings and privacy

A new section **Settings > General > Listening history**, for every mubox user and not only admins:

- **Keep listening history:** on by default, per person.
- **Export:** CSV or JSON.
- **Clear:** last hour, today, or everything, with a confirmation.

The three old controls leave the Library cleanup section. Data stays in mubox's database and is never sent anywhere else.
On a shared server, whoever runs the server could still open the database file; the setting's text says so.

## 10. The stats page

A new page **Listening** in the mubox part of the sidebar, for everyone (`/mubox/listening`), built from parts that
exist: `MuboxPage`, the tab bar of Library Health, Feishin's song rows, covers and context menu.

- **Period:** 7 days, 30 days, this year, all time.
- **Overview:** listening time, plays, different songs and artists, each next to the period before; time per day or
  month; the hours you listen most.
- **Songs, Artists, Albums:** most played, with plays and time. Songs can be played or queued as in any list.
- **Skipped:** songs you leave often, to clean up your library.
- **History:** every play by day, with where it was played from. One play can be removed.
- **Empty state** while there is little data, and its own tour, as every new screen has.

Home already has "Most played" and "Recently played" albums. They stay as they are and are not copied.

The app has no chart component. The bars would use the existing progress bar, with no new library. **You see a mockup
and approve it before this page is built.**

## 11. Build order

| Step | What | Where | Done when |
|---|---|---|---|
| 1 | Tables, save, clear, export, settings, per user; old version removed; ADR-0015 | backend | tests pass, two users never see each other's data |
| 2 | New tracker and outbox | player | every case in section 12 has a passing test |
| 3 | Where a song was played from | player | each source in 4.3 is recorded right in the running app |
| 4 | Actions, and the new settings section | player | likes, ratings, playlist and queue adds arrive |
| 5 | Import from Navidrome | backend, one line in the player | running it twice adds nothing the second time |
| 6 | Numbers: summary, top, timeline, history, signals | backend | results match a small history counted by hand |
| 7 | Mockup, then the Listening page | player | you approved the mockup |
| 8 | Tour, README, the old listening check in `docs/testing/library-cleanup-checks.md`, tests in the running app | both | checked in the test app |

**Steps 1 to 4 belong in 2.0.** They replace a version that records wrong data, and before the release nobody has data to
convert. A play that was recorded wrong can't be repaired later.

**Steps 5 to 8 can follow in 2.1.** They only read, and Navidrome keeps its list in the meantime, except for songs that
get deleted.

Steps 1 and 5 to 6 are backend work; section 6.2 is what both sides agree on.

## 12. Tests

**Tracker (automatic).** The 8 cases of section 2, plus:

- crossfade and gapless;
- repeat one, repeat all with one song, repeat all with several;
- shuffle on and off;
- Previous before and after 10 seconds;
- jump forward, backward, and to the start;
- pause for 5 minutes, pause for an hour;
- speed 1.5;
- a song under 30 seconds, and a song with no known length;
- private mode switched on during a song;
- a queue loaded at start but not played;
- a broken file that is passed by itself;
- the last song of the queue, with the web player and with mpv.

**Outbox (automatic).** Backend down then back; the same group sent twice; the app closed during a song; another user
signs in; two web tabs open at once.

**Backend (automatic).** Two users; the same id twice; bad values; the switch off; clear by period; same song with a new
id; a duplicate removed and restored; the import's rules in section 7; the days around a clock change.

**In the test app.** A fixed list of about 15 actions (play an album, skip, repeat, close during a song, use Auto DJ and
so on), then the saved records are compared with the list one by one. The number of plays is also compared with
Navidrome's. The test uses a copy, not your real library.

## 13. Questions from the first plan, answered

| Question | Answer |
|---|---|
| Do 30 seconds and 80% hold for every length? | 30 seconds shrinks for short songs. The rules can change without losing data. |
| How long are raw records kept? | For good. They are small. |
| Use Navidrome's play counts? | Yes, its dated plays (section 7), not the bare totals. |
| Ship with the cleanup or alone? | Recording with 2.0, the page after it. |

## 14. Not in this plan

Recommendations and smart playlists (Update 3), sending plays to Last.fm or ListenBrainz (Feishin and Navidrome do that
already), comparing people with each other, and plays on a phone without Navidrome (Update 5).
