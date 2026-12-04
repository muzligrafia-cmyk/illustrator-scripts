# create-individual-artboards

Gives every selected artwork its own artboard (a group counts as one). The artboards are laid out in a tidy grid, numbered in visual order (rows left to right, top to bottom), and the artwork moves with them.

**CreateIndividualArtboards.ahk** runs it (AutoHotkey v2). Keep it next to **CreateIndividualArtboards.jsx**.

Press **Shift + 0** to open the options panel. It always starts from your last-used settings, so pressing Enter (or Create) runs it straight away.

While you're typing live text, Shift + 0 still types § as usual.

## Options

Hover over any option for a short explanation.

- **Size:** Largest (every artboard as wide as the widest and as tall as the tallest artwork) · Custom (a size you type in, artwork may overflow) · Fit to artwork (each artboard hugs its own artwork)
- **Custom size extras:** No fit · Fit inside (proportions kept) · Stretch · Fill width · Fill height, plus a "Scale strokes" switch
- **Position:** click a dot in the 3 × 3 picker (not used with "Fit to artwork")
- **Padding:** four sides in a + shape, with a link icon in the middle to set them together (0 = no padding). The units dropdown next to it also applies to the custom size and the gap
- **Measure:** "Visible bounds" switch (includes stroke widths)
- **Grid:** columns (Auto or a number), gap, and whether to keep or replace the existing artboards

Clipping masks always count by their mask shape, never by the hidden content inside them.

Settings are saved to `%AppData%\CreateIndividualArtboards\CreateIndividualArtboards_settings.txt`, so it works from a protected system folder too.
