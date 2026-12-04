# miscellaneous

Third-party scripts, some with Máté's edits. Authors' notices inside the files are kept; check each author's terms before reusing them.

| File | What it does | Credit noted in file |
|---|---|---|
| CMYKtoPMS.js | Finds the closest Pantone match for a colour | John Wundes |
| Crusoe_MarginGuides_v1.jsx | Creates margin guides on artboards | Jon Brommet / Crusoe Design Co. |
| Logo-Grid-Lines.jsx | Draws construction grid lines for selected artwork | Studio Gibbous |
| MonolineText.jsx | Creates single-line text (letters redrawn as real curves by Máté; options for size, spacing, alignment, stroke and laser colours) | None found |
| RemoveUnusedSwatches.jsx | Removes unused swatches | None found |
| expandDashedStroke.jsx | Splits dashed strokes into separate lines | sttk3.com |
| renderSwatchLegend.jsx | Creates a swatch legend | John Wundes and other contributors |

## MonolineText

Press **F5** in Illustrator (needs **MonolineText.ahk** running, AutoHotkey v2, kept next to MonolineText.jsx) or run it from File > Scripts.

- Nothing selected: writes new single-line text in the middle of the screen.
- A Monoline Text selected: opens it again to change the text or any option. The new version replaces the old one in the same spot.

Options: font size, letter spacing, line spacing, alignment (left / centre / right), stroke width, and colour (inner cut, outer cut, score, perforation, marking, or a custom colour). The last used options are remembered in `%AppData%\MonolineText\settings.txt`.

All letters, including the Hungarian accented ones, are real curves. Digits and symbols still use the original straight-line drawings.
