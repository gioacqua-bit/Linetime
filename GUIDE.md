# Linetime user guide

Linetime shows a collection of stories, or a book divided into chapters, as a timeline. Each piece is a point on a horizontal line. You can read and edit any piece in a sidebar, rearrange the pieces by dragging them, keep a story bible beside them, and read the whole work as one text.

A story with several storylines can have parallel **threads**, one line each, which split and join where groups of characters separate or meet. Beside the timeline, Linetime keeps sheets for your **characters** and your **world-building**, and a **brainstorm** board of linked ideas.

This guide covers everything you need to start. It takes about fifteen minutes to read.

**Keyboard shortcuts.** Where this guide says **Ctrl**, use **Cmd** on a Mac.

---

## Quick start

1. Open Linetime and click **New project**.
2. Type a title, choose a structure (see [Types of piece](#types-of-piece)), and click **Choose location and create**. Pick the folder where the project should live; Linetime creates a subfolder named after the title.
3. Click **+ Add piece** above the timeline, then click the **+** where the piece should go. The new piece opens in the sidebar.
4. Type a title at the top of the sidebar, write the text, and click **Save** (or press **Ctrl+S**).
5. Close the sidebar with **Esc**. Your piece now appears on the timeline.

---

## Projects

### Project folder

A project is an ordinary folder on your computer:

```
The Lighthouse/
  linetime.json        order of the pieces, threads, types, title, export options
  story-bible.md       the story bible
  pieces/
    the-keeper.md      one Markdown file per piece
    low-tide.md
  characters/
    mara-ilves.md      one Markdown file per character
  world/
    vell-harbour.md    one Markdown file per world-building entry
  brainstorm/
    fog-as-memory.md   one Markdown file per idea
    images/            pictures added to ideas
  dictionary.txt       the project's own words, for the spelling check
  vocabulary.md        the project's preferred forms of words
```

Linetime creates the `characters`, `world` and `brainstorm` folders, and `dictionary.txt`, the first time you add something to them. You write `vocabulary.md` yourself (see [Spelling and vocabulary](#spelling-and-vocabulary)).

Because the pieces are plain text files, you can back them up, sync them with a cloud service, or keep them under version control. You can also edit them in another program while Linetime is open. When you return to Linetime, it reloads any file that changed, unless the same piece has unsaved changes in Linetime.

Markdown files that you copy into `pieces/` appear as new pieces the next time Linetime reads the folder.

### Project menu

Click the project title at the top left to open the project menu. From there you can:

- switch between recent projects
- create a **New project**
- open an existing project with **Open project folder**
- check the spelling of the whole project with **Check spelling**
- change the **Project settings**

Linetime reopens the last project when it starts.

### Project settings

The settings hold the project's title, subtitle and author, which also appear on the title page of a LaTeX export. They also hold the types of piece, the file name of the story bible (by default `story-bible.md`), and the language of the spelling check.

Under **Writing**, three options apply to every project on this computer:

- **Check spelling and vocabulary**
- **Highlight the paragraph being written**
- **Typewriter scrolling in focus mode**

All three are on at first.

**Remove from list** forgets the project in Linetime's menu. The folder and its files stay on your computer, and you can open the folder again later.

---

## Views

The tabs at the top switch between the views of a project:

| Tab | Shows |
|---|---|
| **Timeline** | The pieces in order, on one line or on several parallel threads |
| **Characters** | A sheet for each character |
| **World-building** | A sheet for each place, faction, object or event |
| **Brainstorm** | A board of ideas, which you link and arrange freely |
| **Story bible** | Opens the story bible in the sidebar, beside the current view |
| **Preview** | The whole work, or one thread, as one formatted text |

---

## Timeline

### Reading the timeline

- **Title:** above each point.
- **Word count:** below each point, or the status if the piece has no text yet.
- **Marker:** the shape and colour show the piece's type. A faded marker means the status is Idea.
- **Legend:** at the bottom left, when the project has more than one type.
- **Storage:** at the bottom right, Linetime shows where your work is saved.

**Even** and **By length** at the right of the toolbar change the spacing. With **By length**, the distance between points is proportional to each piece's word count, which shows the pacing of the whole work at a glance.

### Pop-up summary

Click a point to see a pop-up with the piece's summary, type, status, word count and place in the reading order. If characters or ideas are linked to the piece, the pop-up lists them. Click a character to highlight all their pieces, or an idea to show it on the brainstorm board. Click anywhere else to close the pop-up.

The pop-up has these controls:

| Control | Action | Shortcut |
|---|---|---|
| **Story time** | The date or period when the piece happens in the story (see [Story time](#story-time)) | |
| **Thread** | Moves the piece to another thread, when there is more than one | |
| **Split thread here** | Starts a new thread after this piece (see [Threads](#threads)) | |
| **Join a thread here** | Makes another thread end in this piece | |
| **Open the full text** | Opens the piece in the sidebar | |
| **‹** and **›** | Moves the piece one place earlier or later | Alt+← and Alt+→ |
| Bin icon | Deletes the piece, after asking | Delete |

### Adding a piece

Click **+ Add piece** above the timeline. A gold **+** appears at every position on every thread: before the first piece, between each pair, and after the last. Click the one you want. Esc cancels.

You can also hover over the line between two points and click the **+** that appears there.

A new piece takes the type of the piece before it, and starts with status Idea.

### Reordering

Drag a point along the line. A gold bar shows where it will land; release to drop it. When there are several threads, drag the point up or down to move it to another thread. Near the edge of the window, the timeline scrolls. Esc cancels a drag.

To scroll the timeline, you can also drag its background.

### Deleting

Use the bin icon in the pop-up, or **Delete piece** in the sidebar's **Details**. Linetime always asks first, and names the file it will remove. To bring the piece back, use **Undo** on the timeline.

### Undo and redo

The arrows in the timeline toolbar undo and redo changes to the timeline: moves, changes of thread, splits, joins, new, renamed and removed threads, story-time dates, and deleted pieces. Hover over an arrow to see which change it will undo. With the timeline in front and no text field selected, **Ctrl+Z** undoes and **Ctrl+Shift+Z** redoes.

Undo on the timeline never changes the text of a piece. The text has its own undo in the sidebar.

### Threads

A thread is one line of the timeline. A project starts with a single thread. Add more when the story follows groups of characters, or parts of the world, that do not meet for a while.

- **+ New thread** adds an empty thread below the others. Click a **+** on its line to add a piece, or drag pieces onto it.
- **Split thread here**, in a piece's pop-up, starts a new thread after that piece. Choose which of the later pieces follow the new thread. A curve shows where the threads separate.
- **Join a thread here** makes another thread end in this piece. Its later pieces, if any, move into this piece's thread. A curve shows where the threads meet.

All threads share one reading order. The points of different threads never stand above each other: each point keeps its place in the order in which the pieces are read.

Each thread's title stays visible at the left while you scroll. Click a title to rename it. The **⋯** button beside the title opens the thread's menu:

- **Rename thread** and a choice of colour
- **Show only this thread**, which fades the others
- **Read this thread in Preview**
- **Detach** or **Stop joining**, which remove a split or join curve
- **Move thread up** and **Move thread down**
- **Remove thread**, which moves its pieces to the thread above and deletes no file

### Story time

The reading order is not always the order in which events happen. A flashback is read late but happens early. Give a piece a date or period in the **Story time** field of its pop-up, or in the sidebar's **Details**. Free text works, for example `March 1891`, `14 March 1891`, `1891-03-14`, `Winter 1890` or `Day 3`.

**Story time** in the toolbar lays the timeline out in the order of the story's events. In this layout, each point also shows its place in the reading order, for example **read 5th**. Dragging a point sideways changes only the story-time order; the reading order stays as it is.

**Arrange by dates** sorts the pieces that have a date into date order. Pieces without a date keep their places, so you can still place them by hand.

### Character presence

When the project has characters, the toolbar shows **Highlight**. Choose a character to highlight every piece where the character appears, on every thread; the other pieces fade. Each thread's title then shows how many of its pieces include the character. You can also click **Show on timeline** on a character's sheet, or a character in a piece's pop-up.

### Searching

Type in **Find in all pieces**. Each point shows how many matches its piece contains, and pieces without matches fade. Matches are highlighted in the sidebar's preview and in the whole-work preview.

---

## Sidebar editor

### Editing

The sidebar shows the piece's title at the top and its text below, in Markdown. An empty piece shows the note *Click to write. Markdown-friendly.* in the writing area until you type.

A soft band highlights the paragraph that holds the cursor. A paragraph that wraps onto several lines is highlighted as a whole. The band disappears while you select text across paragraphs. You can turn it off in the project settings, under **Writing**.

The toolbar holds:

| Control | Action | Shortcut |
|---|---|---|
| Undo, Redo | Steps back and forward through your edits | Ctrl+Z, Ctrl+Shift+Z |
| **Focus** | Opens focus mode | Ctrl+Shift+F |
| **Save** | Writes the piece to its file | Ctrl+S |
| Close | Closes the sidebar | Esc |

Linetime never saves the text on its own. A gold dot and **Unsaved changes** show that there is something to save. If you close the sidebar, open another piece, or quit with unsaved changes, Linetime asks whether to save them first.

When you change a piece's title and save, its file is renamed to match.

Changes to the timeline itself are saved at once: adding, moving and deleting pieces, and changes to threads and story time.

### Word count

The line under the title shows the word count. While you edit, it also shows the difference since the last save, for example **+42**. Select some text to see how many words the selection contains. Hover over the count to see the number of characters and an estimated reading time.

Markdown symbols, scene breaks and punctuation are not counted, so the number is close to what a word processor reports.

### Markdown and Preview

**Markdown** shows the text as you type it; **Preview** shows it formatted. Linetime understands:

| You type | You get |
|---|---|
| `*italic*` or `_italic_` | *italic* |
| `**bold**` | **bold** |
| `~~struck~~` | ~~struck~~ |
| `# Heading`, `## Subheading` | headings |
| `---` on a line of its own | a scene break |
| `> quoted text` | a block quote |
| `- item` or `1. item` | lists, also nested |
| `[link text](https://…)` | a link, which opens in your browser |
| rows like `\| a \| b \|`, with `\|---\|---\|` under the first | a table |
| `[note to self]` | a tinted draft note |

Text in square brackets without a link is shown tinted in the preview. This makes unfinished passages and notes to yourself easy to spot.

### Details panel

Click **Details** to see the piece's:

- **Type** and **Status** (Idea, Draft, Revision, Final)
- **Story time**, the date or period when the piece happens
- **Summary**, which is the text shown in the pop-up
- **Notes and open items**, which are for you and never exported

The panel also has **Move earlier**, **Move later** and **Delete piece**.

### Focus mode

Focus mode widens the editor to the whole window and centres the text in a comfortable column. The toolbar fades until you point at it. Esc leaves focus mode; a second Esc closes the piece.

**Typewriter scrolling** keeps the line you are writing at the same height on the screen, a little above the middle; the text scrolls up as you write. When you scroll with the mouse or trackpad, the text stays where you put it until you type or move the cursor again. You can turn typewriter scrolling off in the project settings, under **Writing**.

### Spelling and vocabulary

Linetime checks the spelling of the piece you are writing with Hunspell, the checker used by LibreOffice. It works the same way on every system and needs no connection.

- **Language.** Each project has its own language: English (US), Italiano or Español. Choose it in the project settings.
- **Unknown words** get a wavy red underline. The word you are typing is not marked until you stop typing.
- **Click an underlined word** to see up to five suggestions. Click a suggestion to use it, or choose:
  - **Add to the project dictionary**, which adds the word to `dictionary.txt`
  - **Ignore in this piece**, which stops marking the word in this piece only
- **Names** of characters, world-building entries and threads count as known words, so you don't need to add them.
- **Code, links and web addresses** are not checked, and neither are abbreviations of up to four capital letters.

**Preferred forms.** `vocabulary.md` in the project folder lists the forms of words that the project prefers. Each line gives the preferred form, an arrow (`←` or `<-`), and the forms to avoid, separated by commas:

```markdown
- grey ← gray
- Vell Harbour ← Vell harbour, Vell-harbour
```

A form to avoid gets a dotted gold underline. Click it to replace it with the preferred form.

**Whole project.** **Check spelling** in the project menu lists, for each piece, the unknown words and the forms to avoid. Click a word to open the piece with the word selected.

You can edit `dictionary.txt` and `vocabulary.md` in any text editor. Linetime reads them again when you come back to its window.

When the check is off in the project settings, the writing area uses your system's spell checker instead.

---

## Story bible

Click the **Story bible** tab at the top to open the project's story bible in the sidebar, beside the current view. It works like a piece: Markdown and Preview, word count, undo, focus mode and Save. Use it for characters, places, timelines, rules of your world, or anything you want to keep at hand while writing.

The story bible is a separate Markdown file in the main project folder, not in `pieces/`, so it never appears on the timeline or in exports of the text. If the file does not exist yet, Linetime creates it the first time you save.

Linetime asks before switching between the story bible and a piece with unsaved changes.

---

## Characters and world-building

**Characters** and **World-building** work the same way. The left column lists the sheets, grouped in folders; the right side shows the selected sheet as a table.

- **+ New character** or **+ New entry** adds a sheet. Type its name at the top.
- Click any field to write in it. Linetime saves the sheet a moment after you stop typing.
- **+ Add a field** adds a field with a name of your own. Click the name to change it; the **×** beside it removes the field.
- **Appears in** marks the pieces where the character or place appears. These marks drive the highlighting on the timeline.
- On a world-building entry, **Characters** links the characters that belong to it.
- **+ Folder** adds a folder. Drag a sheet onto a folder to move it, or choose the folder at the top of the sheet. Click a folder's name to rename it. Deleting a folder moves its sheets to **No folder** and deletes no file.
- **Filter** finds sheets by name or by any text in their fields.

Each sheet is a Markdown file, named after the character or entry. Its fields are sections with `##` headings, so the file reads well in any editor:

```markdown
---
name: "Mara Ilves"
folder: "Main cast"
pieces: ["the-keeper.md","low-tide.md"]
---

## Role

Lighthouse keeper

## Personality

Patient and stubborn; distrusts the guild.
```

A section that Linetime does not know becomes a field of its own.

---

## Brainstorm

The brainstorm board holds ideas as boxes, joined by links.

- **+ Idea** adds a box in the middle of the view and opens it.
- Drag a box to move it. Links keep their connection and slide along the edge of the box.
- **Connect**, then click two boxes, links them. Esc leaves this mode.
- Click a link to select it, then click the **×** on it to remove it.
- Click a box to open it. An idea has a summary, which is shown on the box, notes in Markdown, pictures, and the pieces it belongs to.

Each idea is a Markdown file in `brainstorm/`. Pictures are copied into `brainstorm/images/`. When a piece's pop-up lists an idea, click it to find the idea on the board.

---

## Whole-work preview

Click the **Preview** tab to read the whole work as one formatted text.

- **Left column:**
  - **Thread**, to read a single thread on its own, when there is more than one
  - **Order**, to read in reading order or in story time
  - the total word count and an estimated reading time
  - a subtotal for each type
  - the contents, with each piece's word count, its thread, and a bar that shows its relative length
- **Right column:** all pieces in order, each with its title, type, word count and status.

Click a line in the contents to jump to that piece, or **Edit** beside a title to open it in the sidebar. Pieces with status Idea are left out unless you tick **Include pieces with status Idea**. If the open piece has unsaved changes, the preview includes them and says so at the top.

**Export** at the bottom of the left column exports what the preview shows: the whole project, or the chosen thread.

---

## Types of piece

Types group pieces of the same kind, for example chapters and interludes. Each type has its own marker on the timeline. For storylines that run in parallel, [threads](#threads) usually work better than types.

A new project starts from one of three structures:

| Structure | Types |
|---|---|
| Chapters | Chapter |
| Chapters and interludes | Chapter, Interlude |
| Two threads and a frame | Thread A, Thread B, Frame |

In **Project settings**, you can rename types, add new ones, and choose each type's marker shape (disc, ring, diamond or square) and colour. **Italic** sets the titles of that type in italic and in the type's colour. A type that is still used by a piece cannot be removed; change those pieces' type first.

---

## Export

Click **Export** and choose a format.

| Format | Result |
|---|---|
| **Markdown** | One `.md` file with all pieces, each under its title |
| **LaTeX** | A `.zip` with `main.tex` and one `.tex` file per piece, ready to compile |
| **Linetime project** | A `.zip` of the whole project folder, for backups or another computer |

For Markdown and LaTeX, you can export:

- the whole project
- **one thread**, when there is more than one
- only the open piece

**Order** chooses between reading order and story time. **Label each piece with its thread** adds a line under each piece's title with the name of its thread; in story-time order, the label also gives the date. In LaTeX, the label uses the command `\threadlabel`. **Start a new part whenever the thread changes** adds a `\part*` heading with the thread's name.

Pieces with status Idea are left out unless you untick that option.

The **Linetime project** export includes the characters, world-building entries, ideas and pictures.

### LaTeX options

- **Each piece becomes** a chapter, an unnumbered chapter, or a section (article class).
- **Engine:** pdfLaTeX, or LuaLaTeX and XeLaTeX. If the text contains characters that pdfLaTeX cannot typeset by default, such as Greek or phonetic symbols, the dialog says so. Choose LuaLaTeX or XeLaTeX in that case.
- **Preamble additions** are added after the default packages, for example a page size with `\usepackage[paperwidth=6in,paperheight=9in]{geometry}`. To change how scene breaks or thread labels look, define `\scenebreak` or `\threadlabel` here.

Linetime remembers these options for each project.

---

## Appearance

The sun and moon icon in the top bar switches between light and dark mode. Linetime remembers your choice; until you choose, it follows your system's setting.

---

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| **Ctrl+S** | Save the open piece or story bible |
| **Ctrl+Z** / **Ctrl+Shift+Z** | Undo / redo (also **Ctrl+Y**). In the sidebar, for the text; on the timeline, for timeline changes |
| **Ctrl+Shift+F** | Focus mode on or off |
| **Esc** | Close a menu, the pop-up, focus mode or the sidebar, in that order. On the brainstorm board, leave **Connect** |
| **Alt+←** / **Alt+→** | In a pop-up: move the piece earlier or later |
| **Delete** | In a pop-up: delete the piece, after confirming |

---

## Common questions

**Where is my work saved?** In the project folder you chose, one file per piece. The note at the bottom right of the timeline names the folder.

**Can I edit a piece in another program?** Yes. Linetime reloads the file when you come back to it, unless you have unsaved changes to that piece in Linetime.

**Why can't Linetime open a folder I typed?** For safety, Linetime can only read and write inside folders that you chose in its folder dialog. Use **Open project folder** to give it access.

**How do I move a project to another computer?** Copy the project folder, or use **Export → Linetime project** and unzip the file on the other computer. Then use **Open project folder** there.

**I deleted a piece by mistake.** Use **Undo** on the timeline, or press Ctrl+Z with the timeline in front. Undo history lasts until you close the project. After that, a backup or your cloud service's deleted files may still hold the file.

**I deleted a character or an idea by mistake.** These deletions cannot be undone in Linetime. A backup or your cloud service's deleted files may still hold the file.

**Why is a correct word underlined?** It is not in the dictionary of the project's language. Click it and choose **Add to the project dictionary**. If many words are underlined, check the language in the project settings.

**Does a project from Linetime 1.0 still open?** Yes. Linetime 1.1 adds threads and story-time order to `linetime.json` the first time it saves the project. Linetime 1.0 can still open the project afterwards, but it ignores threads, story time, characters, world-building and the brainstorm, and a piece saved in Linetime 1.0 loses its story-time date.
