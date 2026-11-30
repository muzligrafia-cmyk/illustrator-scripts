# laser-colors

Applies laser colours to the selection with hotkeys (needs AutoHotkey v2; RGB documents only). Keep both files in the same folder.

| Hotkey | Result |
|---|---|
| Alt+0 | Inner cut: green stroke |
| Alt+0 twice quickly | Outer cut: pink stroke |
| Alt+1 | Scoring: red stroke |
| Alt+2 | Perforation: blue stroke |
| Alt+3 | Marking: black stroke |
| Alt+4 | Engraving: black fill |

For pink, hold Alt and tap 0 twice within 0.4 seconds. A single tap turns green once that time has passed, so green appears a moment after the tap. To change the time, edit `DOUBLE_TAP_MS` near the top of `LaserColor.ahk`.
