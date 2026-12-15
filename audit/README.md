# Audit v3.7
Adobe Illustrator script that acts as a janitor; cross-checks all vector data prior to sending it to laser cutting against a database of preset RGB values to see if it's compliant with the laser cutter colors. It flags improper colours, illegal fills, unsplit compounds, empty compounds, invisible paths and wrong pink-green color pairings regarding inner-outer cut hierarchy. Non-compliant elements are flagged as blue for the user to manually check. After the script is run, it outputs a ScriptAlert containing information whether the selected artwork is laser compliant or if anything was flagged.

The script checks for five individual RGB colors – the script will flag everything in a CMYK document as non-compliant.

1. GREEN: 0, 255, 0 – Inner (primary) cuts simple closed paths or open paths. This is stroke only.
2. PINK: 255, 0, 255 – Outer (secondary) cuts that are either the outer contours of compound paths, or any closed path that nests other paths inside that aren't explicitly marked as RED, BLUE or BLACK. This is stroke only.
3. RED: 255, 0, 0, – Scoring lines. This is stroke only.
4. BLUE: 0, 0, 255 – Perforation lines. This is stroke only.
5. BLACK: 0, 0, 0 – Laser markings (superficial laser burning) or engraving. This applies both to strokes or solid fills.

NOTE: the pairing check only "sees" what's selected. Select the whole part (outer cut + all its holes), or the check can't know what's inside what.

Previous changelog:

# v3.7:
Speed-up of the pairing check (same method as Recolor.jsx V2.2). Very detailed outlines (lots of small curves = thousands of short pieces) froze Illustrator, because every test point was compared with every piece. Each shape now sorts its pieces into horizontal strips, so a point only looks at the pieces at its own height. Same results as v3.6. See [prep-and-recolor](../prep-and-recolor/README.md) for how pink/green nesting is decided.

# v3.6:
Wrong-pairing highlight changed from deep orange to neon blue (0, 255, 255).

# v3.5 changes:
- Pink/green pairing check, using the same inside/outside geometry as Prep.js and Recolor.jsx (works on loose paths, not just compounds). Every pink/green cut line gets a nesting depth = how many closed. Cut shapes it sits inside.
- Then: PINK  = even depth (0, 2, 4...) AND has a cut line inside it. GREEN = everything else (holes, lone shapes, open lines)
So: part = pink, its holes = green, a part inside a hole = pink if it has holes of its own (otherwise green), its holes = green, and so on.
- Wrong pairings get a neon blue 2pt outline (fill untouched, so the shapes inside stay visible) and go to the "WRONG PAIRING" layer, which always sits above "NOT LASER COMPLIANT".
- Colour matching is exact: values are rounded to whole numbers, i.e. exactly what the hex code shows (same as Prep.js). No tolerance.
- Fix: grayscale black now means 100% gray (it used to accept 0% = white).

# v3.4 behaviour retained:
- Non-compliant items: yellow fill + stroke, moved to "NOT LASER COMPLIANT".
- Empty compounds and ghost paths (no fill, no stroke) are flagged.
- Moving happens AFTER the audit pass so groups aren't changed mid-loop.
- Selection-only scope. Text frames, rasters, placed items are ignored.
