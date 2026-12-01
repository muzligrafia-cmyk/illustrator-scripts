# prep-and-recolor

- **Prep.js**: standardises the selection's stroke colours for laser cutting. Black, red and blue keep their meaning; other lines become pink or green cuts based on nesting. Items it can't process go to a "skipped" layer.
- **Recolor.jsx**: recolours the selected paths pink or green based on nesting, whatever their original colour, and removes their fill.

Both set cut strokes to 1 pt, also in Large Canvas documents (artboards over 5.77 m).
