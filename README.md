# Seating Planner

A visual seating-arrangement planner. The first layout is a ballroom: a floor plan in feet, real table sizes, and tools for numbering tables. Later milestones add guests, seat assignment, and shared editing.

## Milestone 2

Guests are people in groups. Import a CSV with either a `name` column or `name1` through `name6`, plus optional `tags` and `table` columns. See `samples/guests.csv`. The guest list can be searched, filtered by tag or table, and edited (merge, split, rename, delete). A `table` value seats that group at the matching table.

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
npm run build
```

The dev server and the production build both use the base path `/seating-planner/`. Open the app at `http://localhost:5173/seating-planner/`.

GitHub Pages publishes `main` to https://hsverdlove.github.io/seating-planner/. In the repository settings, Pages must use **GitHub Actions** as the source.
