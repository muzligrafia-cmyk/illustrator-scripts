# qr-code-generator

**QRGenerator.jsx**: opens a window that generates static QR codes as clean vector artwork, with a live preview. No internet needed, everything is generated inside Illustrator.

## How to run
File > Scripts > Other Script… and pick **QRGenerator.jsx** (or put it in Illustrator's Scripts folder to have it in the menu).

## Content types
Web link, plain text, phone call, email (address, subject, message), SMS, Wi-Fi login (name, password, security, hidden network), contact card (vCard), map location (Google Maps link or `geo:`), calendar event (date, start/end time or all-day, location, description).

## Style
- Made for: **Print / screen** or **Laser engraving**
- Module shape: square, rounded square or dot, with a size % to separate them
- Corner eyes: square, rounded or circle
- Quiet zone width (in modules), logo space in the middle (15 / 20 / 25%), error correction (Auto, L, M, Q, H)
- Print: code colour (black = K 100 in CMYK documents) or a custom hex, separate eye colour, background (none, white or custom)
- Laser: the code is one compound path with an RGB 0,0,0 fill and no stroke (engraving); optional green cut outline around the quiet zone, with a corner radius. Warns if the document is CMYK.

## Size and placement
- **Centre of the active artboard**, at a size in mm, or
- **Fit into the selected object**: select a placeholder before running; it can be deleted afterwards.

The size is the code itself; the quiet zone is added around it. Works in Large Canvas documents too.

## Good to know
- The result is a group on the active layer, named after the content.
- Plain square codes are drawn as merged outlines with real holes, not separate squares.
- In styled modes the small alignment patterns are drawn solid, so phones lock on reliably.
- Always test-scan styled codes (dots, rounded, logo space, colours) with a phone before printing or cutting.
- Options are saved in `%AppData%\QRGenerator\settings.txt` (Wi-Fi passwords are not saved).
