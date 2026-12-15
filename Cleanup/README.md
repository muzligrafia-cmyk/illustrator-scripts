# Cleanup
Adobe Illustrator script to clean up vector data prior to laser cutting.

## How to run
- **Ctrl+F5**: runs the cleanup with the saved options.
- **Ctrl+Alt+F5**: opens the options window (*Save*, or *Save and run*).

Both hotkeys come from **Cleanup.ahk** (AutoHotkey v2), kept in the same folder as Cleanup.js. Running Cleanup.js from File > Scripts uses the saved options. Options are saved in `%AppData%\Cleanup\settings.txt`.

# Changelog

# v2.6:
- New check: useless points on straight lines get removed. A point counts as useless when it has no curve handles, the lines on both sides of it are straight, and it sits on the straight line between its neighbours (within 0.01 mm), in order. Removing it doesn't change the shape. Several useless points in a row are checked together, so small errors can't add up.
- End points of open lines and corners are always kept; a closed shape always keeps at least 3 points.
- On/off switch (on by default) and its own "which paths" tick boxes in the options window (default: inner and outer cuts). The count shows in the end report.
- The 0.01 mm tolerance is `STRAIGHT_TOL_MM` in the settings block at the top of Cleanup.js.

# v2.5:
- Speed-up of the duplicate and partial-overlap checks. Very detailed lines (lots of small curves = thousands of short pieces) froze Illustrator, because every checkpoint was compared with every piece of the other line. Each line now sorts its pieces into horizontal strips, so a checkpoint only looks at the pieces at its own height. Same results as v2.4, same tolerances.

# v2.4:
- Options window (Ctrl+Alt+F5) and Cleanup.ahk for the hotkeys.
- New check: close anchor points. Neighbouring points on the same path that sit closer than the tolerance (default 0.99 mm, measured along the line, not straight across) get 0.1 mm dots and a dashed circle on the "duplicates" layer, grouped as "Close points 1", "Close points 2"... Marking only, nothing is moved or merged.
- Tick boxes choose which paths get the close-point check: inner cut, outer cut, score, perforation, marking, engraving (black fill), any other colour. Default: cuts only.
- Duplicates, partial overlaps and close points can each be switched on/off and have their own marker colour (yellow, orange, red, purple or a custom colour). Defaults: duplicates yellow, overlaps orange, close points red.
- Marker colours are never exact laser colours (the red is 235,30,30, not the 255,0,0 score colour); picking an exact laser colour as a custom colour is refused.

# v2.3:
- Speck removal now only touches cuts (exact green 0,255,0 or pink 255,0,255 strokes, including global/CC library swatches).
- Tiny engraving, marking, scoring and perforation bits are kept, and counted in the alert as "Tiny Non-Cut Items Kept".
- Paths with 0–1 anchor points are still deleted whatever their colour.

# v2.2:
- Fixed duplicates being moved but not recoloured (happened with lines pulled out of compound paths, and with zero/hairline strokes).

# v2.1:
- Partial overlaps.
- Lines that share a stretch of at least 1 mm (but where neither fully covers the other) are marked on the "duplicates" layer with a thick yellow copy of the shared stretch + a dashed yellow circle, grouped and named "Overlap 1", "Overlap 2"... The original lines are untouched.
- Items already on the "duplicates" layer are ignored, so re-running the script never treats its own markers as artwork.

# v2.0:
Tolerant duplicate detection (0.05 mm), short-on-long lines, direction/start point independent, compound path fixes.

# v1.4:
Speck detection uses bounding box diagonal as well as area.
