# Nest For Cuts Two - Electric Boogaloo

Nest For Cuts, but on steroids. This one relies on using a swatches.cclib file that contains the material names and corresponding colors to cross-reference your exported vector objects, and separate them accordingly, before arranging them on a separate artboard per material. Also adds the material name on the artboard and can handle multiple cutting mat sizes (the ones I use as of now.)

Optional, but the script holds Normalize.jsx, Prep.jsx and also allows user to customize the angle at which Node tries rotations to fit elements. It's not quite all there yet, but it's a work in progress.

User also has the option to fully opt out from using material names and swatches, in which case previously prepped artwork can also be sorted - otherwise it gets flagged as not being in the cclib file.

The script also accounts for layer order and overlaps, so the user doesn't have to actually group scoring, perforation, marks or engraving to their respective cut shapes anymore.

Running the script takes a hot second for larger objects, but most of the calculation is done in Node.

## One click

Run `NestForCuts_OneClick.jsx` instead of the three separate steps:

1. Select your artwork in Illustrator.
2. Run `NestForCuts_OneClick.jsx` (File > Scripts > Other Script, or from an Action).
3. Choose your settings in the panel and click **Export**.
4. A small "Nesting... X s" window appears while the engine works in the background. On Windows a console window flashes once, then the engine runs minimized in the taskbar. On a Mac a Terminal window opens and says when it's finished; you can close it then.
5. Step 3 runs by itself and shows the usual final alert.

Keep `NestForCuts_OneClick.jsx` in the same folder as `1_ExportForNest.jsx`, `nest.js`, `3_ApplyNest.jsx` and `swatches.cclibs` (and, on a Mac, `2_RunNest.command`). Node.js must be installed (the same as for step 2). The three separate steps still work on their own.

## On a Mac

Everything works the same, except step 2: double-click **`2_RunNest.command`** instead of `2_RunNest.bat`. One click uses it too, so keep it in the folder.

First-time setup on each Mac:

1. Install Node.js from [nodejs.org](https://nodejs.org) (the LTS version).
2. Double-click `2_RunNest.command` once in Finder. macOS will say it can't be opened because it's from an unidentified developer. Click **Done**, open **System Settings > Privacy & Security**, scroll down and click **Open Anyway** next to `2_RunNest.command`. From then on it opens normally, also from one click.
3. If it says you don't have permission to run it (this happens when the file was downloaded on its own instead of in a zip), open Terminal, type `chmod +x ` (with a space at the end), drag `2_RunNest.command` into the Terminal window, and press Enter.

Tip: Terminal leaves its window open after the engine finishes. To have it close by itself, go to Terminal > Settings > Profiles > Shell and set "When the shell exits" to "Close if the shell exited cleanly".

## Fill existing sheets

With **Current document** chosen, tick **Fill existing sheets** to top up the sheets already in the file before new ones are made:

- A sheet is filled only if its artboard is the size of the machine you picked **and its paper name is still on the "Paper Names" layer** (or the "Labels" layer in older files). The name tells the script which paper the sheet is. The names are deleted before cutting, so a sheet without one counts as finished and is left alone.
- Parts already on the sheet stay exactly where they are. New parts of the same paper go into the gaps around them (and into their holes), with the usual spacing and margins.
- Whatever doesn't fit gets new sheets, numbered on from the existing ones ("Kraft (2)" is there, so the next one is "Kraft (3)").
- With **Sort by paper** off, new parts fill the old "paper name here" sheets.
- Untick it to always get fresh sheets. With **New document** it does nothing.

## Large Canvas documents

In a Large Canvas document (an artboard over 5.77 m), choose "Current document" in step 1. "New document" is blocked there, because the parts would change size when copied into the new file.

## Paper names

Every sheet gets its paper name (Arial 35 pt, 1 cm from the top-left corner) on the **"Paper Names"** layer, which sits on top of everything. The names take up no room on the sheet, so parts can go right into the corner underneath them. Delete or hide the layer before cutting, because black text would be marked by the laser.
