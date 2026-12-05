# show-dimensions

**ShowDimensions.jsx**: adds a width and height label above each selected top-level item (a single group gets one label).

## How to run
- **Ctrl+Shift+M**: labels the selection with the saved options.
- **Ctrl+Alt+Shift+M**: opens the options window (*Save only*, or *Save and Apply*).

Both hotkeys come from **ShowDimensions.ahk** (AutoHotkey v2), kept in the same folder as ShowDimensions.jsx. Running it from File > Scripts uses the saved options. Options are saved in `%AppData%\ShowDimensions\settings.txt`.

Note: Ctrl+Shift+M is normally Illustrator's *Object > Transform > Move…*; while the .ahk runs, it labels dimensions instead. Move still opens by pressing Enter with an object selected, or from the menu.

## Options
- Font, style and size (same font picker as Set Text Style, incl. "use the font of the selected text")
- Unit: mm, cm, m, pt, px, picas (3p6), inches, feet + inches, fractional inches (to 1/16"), or the document's ruler units
- Decimal places: 0, 1 or 2 (always that many digits, e.g. 12.50)
- Decimal mark: point or comma
- Show or hide the unit
- Format: `Width: 120 mm | Height: 80 mm`, `120 mm × 80 mm` or `120 × 80 mm` (always width first)
- Text before and after the numbers (default `[` and `]`, can be anything or empty)
- Live preview, using the first selected item's real size

# Changelog

# v2.0:
- Options window (Ctrl+Alt+Shift+M) and ShowDimensions.ahk for the hotkeys.
- Font, size, unit, decimals, decimal mark, unit on/off, label format and text before/after are all adjustable and remembered.
- Numbers now always show the chosen number of decimals (12.50 instead of 12.5).
