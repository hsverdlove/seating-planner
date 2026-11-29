# Seating Planner

A visual seating-arrangement planner. The first layout is a ballroom: a floor plan in feet, real table sizes, and tools for numbering tables. Later milestones add guests, seat assignment, and shared editing.

## Milestone 2

Guests are people in groups. Import a CSV with either a `name` column or `name1` through `name6`, plus optional `tags` and `table` columns. See `samples/guests.csv`. The guest list is search, a tag filter, and add. Double-click a group to rename it, edit tags, assign a table, and merge, split, or delete. A `table` value seats that group together, in one block of chairs.

The toolbar is icons (menu, tools, add, duplicate, delete, undo, zoom). Project files, both CSV exports, and layout settings live in the menu. Lock layout stops dragging and nudging only. Several tables can be selected and edited together, including align and distribute. Occupied chairs are green. Hovering a chair names that guest and highlights the rest of their group.

## Assigning seats

In Assign mode, dragging a chair moves that group and dragging a table moves its guests. From the guest list, drag a group onto a table, or double-click the group and set its table. Drag one group onto another to merge it after a confirmation. If a table move exceeds the target's max, choose Merge anyway, Swap, or Cancel. **Move guests to…** (M) moves a selected table's guests. The summary bar counts guests, seated, unassigned, and over-capacity tables. Assignments can be undone.

**Print…** opens the browser print dialog, which can save a PDF: a landscape floor plan, then guests by table and an alphabetical list. **Export groups** and **Export guest list** use the same save dialog as **Save project**. Locking the layout stops dragging and nudging; tables can still be rotated.

## Milestone 1

- Scaled SVG floor plan (feet), with a room polygon, 1 ft or 6 in grid, snap, alignment guides, zoom, pan, and a scale bar
- Round, oval, and rectangular tables, including one-sided seating
- Dance floor, stage (plain or 4 ft decks), bars, doors, windows, pillars, walls, and labels
- Background image underlay with two-point scale calibration
- Table numbering that stays unique, sequential, and gap-free, including table 0
- Lock, undo/redo, and keyboard shortcuts
- Desktop layout, with a bottom sheet, pinch zoom, and tap selection on a phone
- Starter venue template via **New from template**
- Autosave in this browser, plus JSON save and load

## Scripts

```bash
npm install
npm run dev
npm test
npm run test:rules
npm run build
```

Cloud sign-in and sharing stay hidden until Firebase is configured. Setup is in [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md).

The dev server and the production build both use the base path `/seating-planner/`. Open the app at `http://localhost:5173/seating-planner/`.

GitHub Pages publishes `main` to https://hsverdlove.github.io/seating-planner/. In the repository settings, Pages must use **GitHub Actions** as the source.
