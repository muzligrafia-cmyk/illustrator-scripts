# Changelog

All notable changes to Nest For Cuts Two - Electric Boogaloo.

## Unreleased (mac branch)

### Added
- **Mac support (untested on a real Mac yet).** `2_RunNest.command` is the
  Mac version of `2_RunNest.bat`: double-click it for step 2. It finds Node
  from the nodejs.org installer, Homebrew or nvm. One click works on a Mac
  too: step 1 notices it's on a Mac, leaves a small marker file on the
  Desktop and starts `2_RunNest.command`, which then writes the log and the
  "done" note that one click waits for, like the Windows batch files do.

## 2026-12-01

### Changed
- **Gaps first.** Each part now looks for room inside the area already in
  use (holes, gaps between parts) before spreading out onto fresh sheet.
  Before, it simply took the spot nearest the top-left corner, so a part
  could land below a big frame even when the frame's hole had room for it.
  Bigger jobs need the same number of sheets but take about a third longer.
- **Paper names have their own "Paper Names" layer** on top of everything
  (was "Labels") and no longer take up room on the sheet. The "Keep the
  label corner free as" option is gone. Reserving the corner made big parts
  such as frames turn 45°, because a diagonal part could start "in the
  corner" with the name in the empty triangle next to it, wasting the rest
  of the sheet. Now a frame stays straight and the whole sheet is used.
  Fill existing sheets still recognises older files with a "Labels" layer.

### Added
- **One click.** `NestForCuts_OneClick.jsx` runs step 1 (with its panel),
  starts the engine minimized in the background (through two small batch
  files; not VBScript, which Windows is phasing out), shows a small
  "Nesting… X s" window while it waits, then runs step 3 automatically. One script, one
  final alert. If Node.js is missing, the engine fails or it doesn't finish
  in time, an alert says so instead of hanging. The three separate steps
  still work as before.
- **Fill existing sheets** (Current document only, ticked by default). New
  parts first go into the gaps and holes on sheets already in the file with
  the same paper and machine size. A sheet counts only while its paper name
  is still on the Paper Names layer, so sheets whose names were deleted (i.e. cut)
  are left alone. Parts already on a sheet never move. New sheets carry on
  the numbering ("Kraft (2)" exists, so the next is "Kraft (3)"; unsorted
  "Sheet N" artboards too). Auto rotation only counts new sheets.

### Fixed
- **Large Canvas documents** (an artboard over 5.77 m). Illustrator stores every
  size at 1/10 in them, so spacing, margins, sheet sizes, labels, Cleanup's
  tolerances and all 1 pt strokes came out 10 times too big. Step 1 now sends
  the document's scale factor to the engine, and steps 2 and 3 use it.
- "New document" is blocked for Large Canvas files (with a message), because
  the parts would change size when copied across. Use "Current document".
- The "Nesting… X s" counter could stay on screen after one-click finished.
  It's now hidden, closed and the screen redrawn as soon as nesting ends,
  and closed again after step 3 as a backup.
- One-click fell back to "now run 2_RunNest" in real Illustrator: the one-click
  request was lost when step 1 hands itself back to Illustrator to run a
  moment later. It now travels along with that handoff.

### Changed
- Default rotation is 45° steps (90°, 10° and Auto are still in the panel).
- Default machine is Trotec 300; GCC (Mercury III) is kept as a legacy option.
- The engine writes its result in one go (temporary file, then renamed), so
  a script waiting for it can never read a half-written file.

## 2026-11-24

### Added
- **Auto rotation.** A fourth choice in step 1's Rotation panel. Step 2 nests
  the job at 90°, 45° and 10° steps at the same time (three copies of the
  engine side by side) and keeps the tightest result: fewest parts left over,
  then fewest sheets, then the least space used on each paper's last sheet.
  Takes about as long as the 10° run on its own. The step 2 window and the
  step 3 alert say which one was kept and what the others gave.
- Short hints next to each rotation choice (boxy / diagonal and fan shapes /
  organic).

### Changed
- **Live text is no longer carried onto the sheets.** Point, area and path
  text is not treated as a loose marking line, and is stripped from parts it
  is grouped with. Only outlined (expanded) text travels with its part, as
  engraving / marking. In "New document" mode the copies simply lose the
  text; in "Current document" mode it stays in the design where it was.
  Step 1's and step 3's alerts say how many text boxes were left out.
- **Built-in Cleanup updated to Cleanup.js V2.3 (Refined Laser Janitor).**
  Specks are only removed if they are cuts. Because Cleanup runs before the
  laser recolour, a "cut" here means a paper-filled outline or an already
  pink / green line. Tiny engraving, marking, scoring and perforation bits are
  kept. Paths with 0-1 anchor points are still removed whatever they are.
- The final alert in step 3 now also reports how many tiny non-cut items
  Cleanup kept.

### Fixed
- **Red scoring lines came out blue.** Illustrator's scripting engine reads a
  chained shortcut (`a ? b : c ? d : e`) the wrong way round, so the line
  colour picker in `3_ApplyNest.jsx` returned blue for red. It is now a plain
  if / else. No other chained shortcuts exist in the scripts.

## 2026-11-22

### Added
- First upload of the three-step pipeline: `1_ExportForNest.jsx` →
  `2_RunNest.bat` (`nest.js`) → `3_ApplyNest.jsx`.
- Paper sorting against `swatches.cclibs` ("Paper Swatches" folder), one run
  of sheets per paper, labelled "Series – Paper" (Arial 35 pt, 1 cm from the
  top-left corner, on the "Labels" layer). Overflow continues on extra sheets.
- Machine sheet sizes: GCC (Mercury III), Trotec 300, Dömpi (Trotec 400).
- Output to the current document or a new document (sent across in one copy).
- Label space kept free as a text box or a full-width strip.
- Optional steps: Normalize compound paths, Sort by paper, Clean up
  (Cleanup.js rules, worked out in Node), Recolour for laser (Prep.js rules,
  pink / green decided in Node).
- Rotation choice: 90°, 45° or 10° steps, after straightening each part.
- "Count for overlaps": loose scoring, perforation, marking and #000
  engraving travel with the paper part they sit on (stacking order aware).
- Already-prepped (pink / green) artwork can be nested with sorting off;
  loose holes stay with their part.
- Hole filling: smaller parts are nested inside the holes of bigger ones.
