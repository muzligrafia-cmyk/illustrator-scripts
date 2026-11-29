# Nest For Cuts

Arranges parts for laser cutting, and can nest smaller parts inside holes. Needs Node.js.

1. Run `1_ExportForNest.jsx` in Illustrator.
2. Run `2_RunNest.bat` (Windows) or `2_RunNest.command` (Mac).
3. Run `3_ApplyNest.jsx` in Illustrator.

Temporary files `nest_input.json` and `nest_result.json` are saved to the Desktop. Parts that don't fit go to the "UNFITTED" layer.
