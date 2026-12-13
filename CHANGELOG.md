# Changelog

## 1.2.0

### New

- **Highlight of the paragraph being written.** A soft band marks the paragraph that holds the cursor, in the sidebar and in focus mode. A paragraph that wraps onto several lines is highlighted as a whole. The band disappears during a selection across paragraphs and in Preview.
- **Typewriter scrolling** in focus mode: the line being written stays at the same height on the screen. Scrolling with the mouse or trackpad pauses it until you type or move the cursor.
- **Spelling and vocabulary check** with Hunspell, in English (US), Italian or Spanish, chosen for each project.
  - Unknown words get a wavy red underline. Clicking one shows suggestions, **Add to the project dictionary** and **Ignore in this piece**.
  - The project dictionary is `dictionary.txt` in the project folder. Names of characters, world-building entries and threads count as known words.
  - `vocabulary.md` lists the project's preferred forms (`grey ← gray`). Forms to avoid get a dotted gold underline and can be replaced from their menu.
  - **Check spelling** in the project menu lists the words to look at in every piece.
- **Placeholder** in an empty piece: "Click to write. Markdown-friendly."
- **Browser version in each release:** `Linetime.html` is attached to every GitHub release, next to the installers.

### Changed

- Project settings have a **Writing** section: the spelling language for the project, and three options for every project on this computer (spelling check, paragraph highlight, typewriter scrolling).
- When Linetime's spelling check is on, the system's spell checker is switched off in the writing area, so words are not underlined twice.
- The project export includes `dictionary.txt` and `vocabulary.md`.
- The app's content security policy allows WebAssembly and same-origin requests, which the spelling worker needs.

## 1.1.0

### New

- **Threads.** The timeline can hold several parallel threads, one line each, for storylines that follow different characters or parts of the world. Thread titles stay visible at the left while the timeline scrolls. Threads split after a piece and join at a piece; curves show where. All threads share one reading order. Each thread has a menu to rename it, change its colour, show it alone, read it in Preview, move it up or down, or remove it.
- **Story time.** Each piece can have a date or period, in free text. A toolbar switch lays the timeline out in the story's chronological order, and **Arrange by dates** sorts the dated pieces. Dates are saved as `when` in the piece's header.
- **Undo and redo on the timeline** for moves, thread changes, splits, joins, new, renamed, recoloured and removed threads, story-time dates and deleted pieces. A deleted piece's file comes back with undo.
- **Characters** and **World-building** tabs: sheets in folders, with standard fields, fields of your own, and links to pieces and characters. Each sheet is a Markdown file in `characters/` or `world/`.
- **Character presence**: highlight every piece where a character appears, across all threads.
- **Brainstorm** tab: a board of ideas joined by links, with notes, pictures and links to pieces. Each idea is a Markdown file in `brainstorm/`; pictures go to `brainstorm/images/`.
- **Preview by thread and in story time**, with each piece's thread in the contents.
- **Export of a single thread**, in reading order or story time, with an optional thread label under each piece's title (`\threadlabel` in LaTeX) and an optional new part whenever the thread changes. The project export includes characters, world-building, ideas and pictures.

### Changed

- The header has rounded tabs for the views. **Add piece**, **Import .md** and the spacing options moved to a toolbar above the timeline.
- Dark mode uses slate-grey panels, menus and pop-ups.
- A piece's pop-up shows its place in the reading order and in story time, its characters and its ideas.
- The background of the timeline can be dragged to scroll.
- The native layer can read and write binary files, for pictures.

### Compatibility

Projects from Linetime 1.0 open unchanged. Linetime 1.1 adds `threads`, `placement`, `storyOrder` and `folders` to `linetime.json` the first time it saves the project.

## 1.0.0

First release.
