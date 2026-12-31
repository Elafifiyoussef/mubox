# Changelog

What changed in each version of mubox, newest first.

<!--
Adding a version:
- Put it above the last one as "## X.Y.Z - YYYY-MM-DD".
- Use "### New features" and "### Bug fixes", and leave out the one that is empty.
- Write for the person using the app: what they see, not how the code changed.
- Before tagging, put the date on it. The release on GitHub only links here.
- The app shows this file under View release notes.
-->

## 2.0.0 - not released yet

### New features

- **Library Health:** looks your songs up in online music databases and suggests better names, artists, albums, covers, years and genres. Review them as cards, or let the sure ones apply by themselves. Every change can be undone in its History.
- **More than tags:** Library Health also finds duplicates, missing information, missing album tracks and wrong artist pictures, and checks new downloads.
- **Spotify links:** paste a song, album or playlist. mubox finds each song on YouTube and asks you when it isn't sure.
- **New Downloader:** songs show as cards you click to pick, with sorting, filters and a list view. Songs you already have are marked.
- **More links:** YouTube Music album pages and short Spotify share links work too.
- **Original and romanized names:** both show side by side.
- **Tours:** the Downloader and Library Health each have one, and the text of every tour is easier to read.
- **Sidebar progress:** see how downloads and checks are going from any screen.

### Bug fixes

- A failed download says why in plain words.
- Messages no longer cover the buttons at the bottom of a page.
- Trash has one delete button, which empties it or deletes the tracks you ticked.

## 1.3.0 - 2026-12-23

### New features

- **Welcome tour:** a short tour shows where everything is the first time you open mubox. Play it again anytime from Help in the app menu, or turn off tour offers in Settings > General > Tours.
- **Faster start:** your library shows right away, while the download tools finish starting behind it.

### Bug fixes

- The song from last time plays again after you reopen mubox, also on a PC without ffmpeg.
- The page for adding a server no longer opens. If mubox can't start, it says why and offers Try again.
- Closing the restart message no longer restarts mubox, and its button sits below long messages.
- Open menus close when you click the top bar.
- The page no longer resizes when you point at the right panel.
- Tags stay on one line and wrap neatly, and long values wrap in Edit Metadata.
- You can clear a field in Edit Metadata.
- The download queue no longer gets stuck after an unexpected error.
- After a YouTube block, downloads try again after 1 minute instead of 30. Repeated blocks wait longer, up to 30 minutes.

## 1.2.1 - 2026-12-17

### Bug fixes

- A personal My Mix link now shows a warning that it can't be downloaded. Only its song is added, as a Video chip.

## 1.2.0 - 2026-12-17

### New features

- **Playlist options:** in the Downloader, Choose videos now has From video, Max videos, Reload, Load more and Last video first.
- **YouTube mixes:** download a mix from its link. A video played inside a mix offers Get its mix instead.
- **Pick songs like in the library:** click, shift-click, Ctrl+A and Escape in a playlist's song list. Each song shows its cover.
- **No double downloads:** songs already in your library show as In library and can't be picked.
- **Link chips:** each link in the Downloader's link box becomes a chip that shows its kind.
- **Clear list:** empty Recently downloaded without touching your songs, with Undo for 8 seconds.
- **Player bar buttons:** hide or reorder them in Settings > Controls. Their shortcuts still work.
- **Cleaner file names:** new songs are named after their title, and the YouTube ID is kept in the file's tags.
- **Release notes:** they open once after an update, and anytime from View release notes in the app menu.

## 1.1.0 - 2026-12-14

### New features

- **Update button:** when a new version is ready, an Update button shows beside the app menu. Its X hides it.

### Bug fixes

- Updating no longer resets your settings. Before, the update to 1.0.0 could erase them, including your music folder and account.

## 1.0.0 - 2026-12-14

The first release of mubox, a music app for Windows that runs on your own computer: no account, no server to set up.

### New features

- **Downloader:** paste one link, several links or a YouTube playlist, check them, then download. Audio files already on your PC can be added too.
- **My music:** your library by album, artist, genre and song, with search, playlists, a queue and a Now playing panel.
- **Editing:** edit tags and covers, edit a whole album at once, move songs to the trash and undo.
- **Profile:** your name, picture and banner in the app menu.
- **Settings > This PC:** change the password, open, rescan or move the music folder, and open the logs.
- **Updates:** the app menu checks for a new version and installs it.
