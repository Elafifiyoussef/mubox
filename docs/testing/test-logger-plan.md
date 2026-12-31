# Plan: a temporary test logger for the Downloader and Library Health

## Goal

The user is about to test mubox 2.0 with about 500 songs from Spotify and YouTube. They will forget the details, so
mubox must write down what they did, what it decided and why, and what each song looked like before and after. They
then hand over the log folder and the problems are traced from it.

It is temporary: small, off unless a test switch is set, and easy to remove. No UI and no change in the player.

## Before you start

- Work on this PC, in `mubox` (the backend), on the branch that is checked out (`beta/2.0`).
- Leave the existing work as it is and don't reformat it. No `git checkout`, `switch`, `pull`,
  `stash`, `reset`, `restore`, `clean` or `fetch`. Don't commit or push.
- Never touch `Music\mubox`, `%APPDATA%\mubox`, `%APPDATA%\mubox-dev`, `%APPDATA%\feishin` or `D:`. Never close the
  user's everyday mubox (port 45130).
- `%USERPROFILE%\mubox-test` is the user's test app, with its own copy of the code. Don't change or restart it
  while they use it, see "Handing over".
- No mention of an AI or a co-author in code, docs or messages. Never use the em dash.
- Keep it simple: standard library only, no new dependency, no database table.

## The switch

Environment variable `MUBOX_TEST_LOG` = the folder to write to. Not set: every function returns at once and no
folder is made. The player already passes its own environment on to the backend (`service.ts`, `...process.env`), so
`mubox-test\start.ps1` can set it and the everyday app never has it.

## The files

One folder per app start, so they sort in order:

```
test-log\
  2026-12-24_231500\
    0-about.json         start time, mubox version, cleanup settings (without keys)
    1-actions.jsonl      what the user did
    2-downloader.jsonl   what the Downloader decided, and each download's states
    3-cleanup.jsonl      what Library Health found, suggested and decided
    4-songs.jsonl        every change to a song: before and after
    5-errors.jsonl       failures, with the traceback
```

One JSON object per line, UTF-8, Japanese and other text kept readable (`ensure_ascii=False`). Every line starts with
the same fields, in this order:

| Field | Meaning |
| --- | --- |
| `n` | One counter shared by all five files. Sorting by `n` gives the exact order of everything |
| `at` | Local time with milliseconds |
| `event` | Fixed name, such as `download.state` |
| `action` | The `n` of the user action that caused it, or null for background work |
| `song` | The mubox `video_id`, or null |
| `find`, `job`, `run`, `card` | Ids, only when they apply |

Then the event's own fields. A change always has `before` and `after`; a decision always has `why`.

Example, one song (shortened):

```
{"n":41,"at":"...","event":"action","action":41,"song":null,"method":"POST","path":"/finds","body":{...},"status":200}
{"n":44,"at":"...","event":"find.decided","action":null,"song":"sOe8Ics9v9M","find":7,"wanted":{...},"candidates":[...],"why":"..."}
{"n":52,"at":"...","event":"song.tags","action":null,"song":"sOe8Ics9v9M","before":{"album":""},"after":{"album":"BRIGHTNESS"}}
```

## What to log, and where

One new module, `app/testlog.py`, about 100 lines: `on()`, `write(file, event, **fields)`, a lock around the counter
and the append, the action id in a `ContextVar`, and the middleware. Call sites are one line each. Names below were
checked on 2026-12-24.

**1. Actions.** An ASGI middleware added in `main.py` only when the switch is on. It logs every request that is not
GET, with path, JSON body, status, time taken and, when it failed, the answer's error. This covers every button
without touching the routes.
- Take the action's `n` when the request arrives, so what it causes sorts after it. Write the line at the end.
- Use a plain ASGI middleware, so the `ContextVar` reaches the route's thread. Worker threads won't have it: null is
  right there, and the ids link the events.
- Skip completely: `/auth/*`, `/setup/*`, `/listening/*`. Never write headers, cookies, passwords or tokens. For
  `/cleanup/settings` replace every key in `cleanup.settings.SECRETS` with `"set"` or `"empty"`. Uploaded pictures:
  size only.
- Log GET only for failures (status 500 and up).

**2. Downloader.**
- `finds.py`, where finds are inserted: `find.added` (title, artists, length, Spotify id, source title and link).
- `finds._decided`: `find.decided` with what was wanted, the video picked, outcome, `why`, and the candidates and
  rejected ones with their title, channel, length and reason. This is the most useful line in the log.
- `finds._set`: `find.state`, before and after.
- `store.py`, wherever a job is added or its state changes (`set_job`, `set_jobs`, the claim that sets `running`,
  the insert, the deletes): `download.state` with before, after and error.
- `jobs.hold`, `jobs.note_blocked`, `jobs.resume`: `download.pause` with the reason.
- `jobs.run`, at the end: `download.done` with the final path and seconds taken.
- `local_files.py`: `file.added` or `file.skipped` with the reason.

**3. Library Health.**
- `cleanup/pipeline.py`: `run.started` and `run.finished` (trigger, counts, state), and per song `song.checked` with
  the clues used (title, artists, album, length, album from the Spotify link), the best matches with their scores,
  the chosen album, the result (applied, sent to review, nothing found, skipped) and `why`.
- `cleanup/review.py`, the inserts and updates of `cu_review`: `card.opened` with all its suggestions (value now,
  value suggested, source, score) and `card.closed` with the state (accepted, rejected, replaced). For accepted, also
  which values the user picked or typed themselves.
- `cleanup/downloads.py`, `fix`: the same `song.checked` for a song checked after its download.
- `cleanup/changes.py`, `undo`, and `cleanup/locks.py`: `change.undone`, `lock.added`, `lock.removed`.

**4. Songs.** `tagger.write` is the one place that writes tags to a file. Read the tags before, compare after, and log
`song.tags` with only the fields that changed. `cleanup/writer.py` calls it on a temporary copy, so log the song id,
and log a failed write there as an error. For covers log size and a short hash, never the picture. Also log
`song.moved`, `song.trashed`, `song.restored` and `song.purged` where they happen (`library.py`, `trash.py`).

**5. Errors.** A `logging.Handler` on the root logger for ERROR and above, plus unhandled exceptions from the
middleware.

## Rules for the logger itself

- It never breaks or changes an action: every write is inside `try/except`, and a failure is printed once to the
  normal log.
- Append and flush each line, so a crash loses nothing. Never hold a database transaction open for logging: log
  after the commit.
- Read extra data (tags, the state before) only when the switch is on.
- No size limit is needed: 500 songs should be some tens of MB at most. Measure it and say so if it is more.

## The reader

`app/testlog_report.py`, read only, run as `python testlog_report.py FOLDER`. It joins all sessions and prints:
- counts: found, needs a check, downloaded, failed, cards opened, accepted, rejected, undone;
- songs to look at first: the user picked another video, rejected or undid a suggestion, or changed a song by hand
  after mubox had, plus every failure, with its `why`;
- `--song ID_OR_TEXT`: that song's whole story in order, from the link to the last change.

## Easy to remove

- Mark every call site with the comment `# testlog`, so a search finds them all.
- No other code may depend on it. Removing it means deleting the two files, their test and the marked lines.

## Tests (`app/test/test_testlog.py`)

1. Switch off: nothing is written, and the middleware isn't there.
2. An action writes one line with body and status; passwords, tokens and settings keys never appear in any file.
3. A find that is decided, then downloaded, gives its events in order, with before and after.
4. A card that is accepted and then undone gives `card.closed`, `song.tags` with the right before and after, and
   `change.undone`.
5. A log folder that can't be written to doesn't make the action fail.
6. 20 threads writing together: every line is valid JSON and every `n` is unique.

Then run the whole backend test suite, with the switch on and with it off. It had 772 passing tests before this work.

## Handing over

Don't copy anything into `mubox-test` yourself. When finished, tell the user which backend files changed, the test
results, and the size and speed cost you measured. Whoever looks after the test app then copies them in,
adds this line to `start.ps1`, and restarts it:

```powershell
$env:MUBOX_TEST_LOG = "$t\test-log"
```

After testing, the user hands over `%USERPROFILE%\mubox-test\test-log`. The logs hold song names, links and file
paths, so they stay on this PC and never go in the repo.
