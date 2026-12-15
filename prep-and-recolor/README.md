# prep-and-recolor

- **Prep.js**: standardises the selection's stroke colours for laser cutting. Black, red and blue keep their meaning; other lines become pink or green cuts based on nesting. Items it can't process go to a "skipped" layer.
- **Recolor.jsx**: recolours the selected paths pink or green based on nesting, whatever their original colour, and removes their fill.

Both set cut strokes to 1 pt, also in Large Canvas documents (artboards over 5.77 m).

## How pink and green are decided

Every path in the selection gets a **depth**: how many closed shapes it sits completely inside.

| Shape | Colour |
|---|---|
| Depth 0 (inside nothing) with something inside it | Pink (outer cut) |
| Depth 1 (a hole) | Green |
| Depth 2 (a part sitting in a hole) with holes of its own | Pink |
| Anything with nothing inside it, at any depth | Green |
| Open lines | Always green |

So: part = pink, its holes = green, a part inside a hole = pink if it has holes of its own (otherwise green), and so on deeper. Audit.js checks the same rule.

### When is a shape "inside" another?

All-or-nothing, there is no overlap percentage. Shape A is inside shape B only if:

1. B is closed (an open line never contains anything),
2. A's bounding box fits inside B's (0.05 mm slack),
3. B encloses a bigger area than A,
4. every test point on A is inside B or within 0.05 mm of B's outline. Curves are measured as short straight pieces of 0.25 mm; up to 200 points spread along A are tested.

The 0.05 mm slack lets a hole that touches the outer cut still count as inside.

Things to know:

- A shape that pokes out of the outer cut, even slightly, counts as inside nothing. With nothing inside it, it turns **green** — with no warning that it crosses the outer cut.
- On very detailed shapes the test points are spread out (on straight edges only the corners are tested), so a tiny bump between two test points can go unnoticed.

### Speed (Recolor.jsx V2.2)

A very detailed outline (lots of small curves) turns into thousands of short straight pieces. Up to V2.1 every test point was compared with every one of those pieces, which froze Illustrator on such files (several million comparisons).

From V2.2 each closed shape first sorts its pieces into thin horizontal strips. A test point only looks at the pieces in the strip at its own height. The answers are exactly the same as before; on the test file that froze Illustrator the work dropped from about 6.3 million comparisons to about 30,000.

Prep.js (and Audit.js) still use the old, slow method; they get the same speed-up once Recolor has proven itself.
