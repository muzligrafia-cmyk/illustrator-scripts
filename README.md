# Illustrator scripts

My Adobe Illustrator tools, one folder each. Open a folder for details.
Keep the files within a folder together.

The scripts work in Large Canvas documents too (files with an artboard over 5.77 m), where Illustrator stores every size at 1/10. The one exception: Nest For Cuts Two can't build its sheets in a new document from a Large Canvas file, so use "Current document" there.

## Laser and print
| Folder | What it does |
|---|---|
| [audit](audit) | Checks artwork for laser colour compliance and flags problems |
| [Cleanup](Cleanup) | Cleans vector data before laser cutting (specks, duplicate lines) |
| [distill](distill) | Flattens overlapping artwork to its visible parts (3 steps, needs Node.js) |
| [prep-and-recolor](prep-and-recolor) | Sets laser line colours and pink/green cuts |
| [laser-colors](laser-colors) | Hotkeys for inner and outer cut, scoring, perforation, marking and engraving colours |
| [print-markings-for-laser-cutting](print-markings-for-laser-cutting) | Adds dots and a registration frame to printed pages |
| [LED-layout-generator](LED-layout-generator) | Generates LED hole layouts (needs Node.js) |
| [sumoisturize](sumoisturize) | Adds a grey-filled 1 mm inset copy of shapes |
| [qr-code-generator](qr-code-generator) | Generates static QR codes (links, Wi-Fi, contacts…) and EAN-13 barcodes for print or laser engraving |

## Editing and layout
| Folder | What it does |
|---|---|
| [crop-to-rectangle](crop-to-rectangle) | Permanently crops images to drawn rectangles |
| [delete-off-artboard](delete-off-artboard) | Deletes objects that touch no artboard |
| [paste-to-replace](paste-to-replace) | Replaces selected objects with copied artwork |
| [find-and-replace](find-and-replace) | Finds and replaces live text |
| [rearrange-artboards](rearrange-artboards) | Renumbers and grids artboards by visual order |
| [create-individual-artboards](create-individual-artboards) | Gives each selected artwork its own artboard, in a grid |
| [rhinoselect](rhinoselect) | Rhino-style window and crossing selection |
| [rhino-explode-for-illustrator](rhino-explode-for-illustrator) | Breaks paths into segments |
| [exploded-axonometry](exploded-axonometry) | Makes exploded axonometric views or rows of layers |
| [normalize](normalize) | Rebuilds compound paths |
| [set-arial-regular-36pt](set-arial-regular-36pt) | Sets text to Arial Regular 36 pt |
| [show-dimensions](show-dimensions) | Labels object sizes in mm |

## Images
| Folder | What it does |
|---|---|
| [embed-raster-images](embed-raster-images) | Embeds linked raster images |
| [sort-images-by-effective-ppi](sort-images-by-effective-ppi) | Sorts images into layers by effective PPI |

## Nesting
| Folder | What it does |
|---|---|
| [Nest4Cuts](Nest4Cuts) | Nest For Cuts Two: arranges parts onto laser-cutting sheets, sorted by paper (needs Node.js) |

## Other
| Folder | What it does |
|---|---|
| [miscellaneous](miscellaneous) | Third-party scripts, some edited, with credits |
