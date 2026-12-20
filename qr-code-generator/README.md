# qr-code-generator

**QRGenerator.jsx**: opens a window that generates static **QR codes** and **EAN-13 barcodes** as clean vector artwork. The preview updates as you type. No internet needed: everything is generated inside Illustrator.

## How to run
File > Scripts > Other Script… and pick **QRGenerator.jsx** (or put it in Illustrator's Scripts folder to have it in the menu).

At the top of the window, **Make a: QR code / Barcode** switches between the two. The three tabs (Content, Style, Size & placement) stay the same; only what's inside them changes. Each mode remembers its own settings.

The result is placed **in the middle of your current view**: scroll or zoom to the right spot before clicking Create.

## QR codes
- **Content:** web link, plain text, phone call, email (address, subject, message), SMS, Wi-Fi login (name, password, security, hidden network), contact card (vCard), map location (Google Maps link or `geo:`), calendar event (date, start/end time or all-day, location, description).
- **Style:** module shape (square, rounded square, dot, with a size %), corner eyes (square, rounded, circle), quiet zone, logo space in the middle (15 / 20 / 25%), error correction (Auto, L, M, Q, H).
- **Print:** code colour (black = K 100 in CMYK documents) or a custom hex, separate eye colour, background (none, white or custom).
- **Laser:** the code is one compound path with an RGB 0,0,0 fill and no stroke (engraving); optional green cut outline around the quiet zone, with a corner radius.
- **Size:** the code itself in mm; the quiet zone is added around it.
- Plain square codes are drawn as merged outlines with real holes. In styled modes the small alignment patterns are drawn solid so phones lock on reliably.

## Barcodes (EAN-13)
- **Number:** type 12 digits and the check digit is calculated; type all 13 and it's checked. Spaces and dashes are ignored. The window shows the prefix (e.g. 599 = GS1 Hungary, 978/979 = books).
- **Add-on:** optional 2- or 5-digit add-on for magazines and books.
- **Several numbers at once:** paste a list (straight from Excel), one number per line. Each line is checked; the barcodes are laid out in a grid (columns and gap in mm), each in its own group, optionally named after its number.
- **Style:** bar height (at 100%, 22.85 mm = standard), digits under the bars (OCR-B or Arial, always outlined; Arial is used if OCR-B isn't installed), quiet-zone marker ( > ), bar width reduction for ink spread.
- **Print:** bar colour (black = K 100 in CMYK documents) or a custom hex; background (none, white or custom).
- **Laser:** bars and digits become one RGB 0,0,0 compound path, no stroke; optional green cut outline around the quiet zones.
- **Size:** magnification (80–200% allowed; 100% = 37.29 × 25.93 mm) or a width in mm. The size includes the quiet zones (11 bars left, 7 right), as in the GS1 standard.

## Good to know
- Works in Large Canvas documents too.
- Always test-scan styled QR codes (dots, rounded, logo space, colours) with a phone before printing or cutting.
- Options are saved in `%AppData%\QRGenerator\settings.txt` (Wi-Fi passwords are not saved).

# Changelog

# v2.0:
- EAN-13 barcodes: automatic check digit, 2-/5-digit add-ons, OCR-B digits, quiet-zone marker, bar width reduction, magnification or width, several numbers at once in a grid.
- QR code / Barcode switch at the top of the window.
- The preview updates as you type (no Refresh button).
- Codes are placed in the middle of the current view (the artboard and placeholder options are gone).

# v1.0:
- First version: static QR codes for print and laser engraving.
