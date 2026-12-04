# create-individual-artboards

Gives every selected artwork its own artboard (a group counts as one). The artboards are laid out in a tidy grid, numbered in visual order (rows left to right, top to bottom), and the artwork moves with them.

**CreateIndividualArtboards.ahk** runs it (AutoHotkey v2). Keep it next to **CreateIndividualArtboards.jsx**.

| Keys | What it does |
|---|---|
| Shift + 0 | Quick run with the last-used settings (opens the options the very first time) |
| Shift + Alt + 0 | Opens the options, saves them, then runs |

While you're typing live text, Shift + 0 still types § as usual.

## Options

- **Artboard size:** same size for all, based on the largest artwork (widest × tallest) · same custom size for all · fit each artboard to its artwork
- **Fit artwork onto artboards** (custom size only): no fit · fit inside, keeping the aspect ratio · stretch · fill width · fill height, plus a "Scale stroke widths too" switch
- **Position:** 9-point alignment (not used with "fit to artwork")
- **Padding:** 4 sides in a + layout with a link / unlink button (0 = no padding), plus the units dropdown (mm, cm, m, in, pt, px, pica), which also applies to the custom size and the gap
- **Measuring:** "Visible bounds" switch (includes stroke widths)
- **Grid:** columns (0 = automatic), gap, keep or replace the existing artboards

Clipping masks always count by their mask shape, never by the hidden content inside them.

Settings are saved to `CreateIndividualArtboards_settings.txt` next to the script. If that folder can't be written to, they go to `%AppData%\CreateIndividualArtboards` instead.
