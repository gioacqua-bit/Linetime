# Changelog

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
