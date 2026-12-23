# Boardplan · Basement

[Open the planner](https://arcanearts.github.io/BasementRoom/) · [Save the original field packet (PDF)](https://arcanearts.github.io/BasementRoom/BasementRoom.pdf)

## iOS app

The iPhone app in `ios/` bundles the same planner, so it opens without a connection. It adds a PDF export through the share sheet, haptics and storage outside the browser. Edits in Safari and in the app are separate. To move a plan over, use **Export → Share plan link → Copy** in Safari, then **Export → Paste plan link** in the app.

`npm run ios` builds the planner and generates `ios/Boardplan.xcodeproj`. It needs [XcodeGen](https://github.com/yonaskolb/XcodeGen). Run it again after changing the planner. `node ios/icon.js` redraws the icon.

## In a browser on your phone

1. Open the planner over HTTPS. On iPhone, use Safari's **Share → Add to Home Screen**. Open the installed app once while online. In **Export**, look for "Ready offline."
2. To bring over edits, use **Export → Share plan link** or **Save plan file** on the first device. Open the link and confirm **Import**, or use **Export → Open plan file** in the installed app. Browsers and installed apps may have separate storage. Changes do not sync automatically.
3. Turn on airplane mode, close the app and reopen it. Check a measurement and the buy list before leaving. Use **Export → Print or save PDF** for a backup of your current plan. The PDF linked above always uses the original measurements.

The room defaults are public. The app stores edits in the browser, without an account or database. Plan links include the entire configuration after `#plan=`. Share them only with people who should see those details. Clearing site data removes saved changes and cached files.

## Find a cut or check a measurement

- **Model:** Drag to orbit. Use two fingers to pinch, twist and pan together. Tap the wood floor or choose *Flooring* for an unobstructed view, then tap a plank for its cutting diagram. Choose *Isolate* for a wall, *Framing* for the studs or *Ceiling* for the top. Open the inspector with the chevron and expand **Panel list** to find a piece by ID.
- **Drawings:** Choose *Plan*, *Elevation*, *Stock* or *Framing*. *Framing* shows a wall's studs and plates flat, with the left edge of each stud measured from the left end. Tap a board to see its cuts. A piece such as D01 keeps its ID across views. Select a source sheet to see all its cuts. Hatching is unused material. Tap a panel or tile to see it on the full sheet, with cut lines and distances from the top left. Wall elevations face the wall from inside, starting at floor left; the door elevation starts at the right-wall junction. Ceiling and underside plans look down from above, with the back wall at the top.
- **Measurements:** Enter decimal or fractional inches, such as `82 1/2`, then press Done or leave the field. Invalid values do not change the model. Check **Areas**, **Remeasure** and the tape-check endpoints. Add access rectangles and measured stud centers before relying on seams. Reset the room from **Export**.
- **Shopping:** Select a sheet size to recalculate every cut. Change the long-edge direction, transport limits, custom stock and spares. Choose one ceiling finish. Under **Framing**, turn off each wall already framed. Expand a lumber group to see which cuts share a stick.
- **Flooring:** The model, drawing and PDF use STAINMASTER Cody Falls Oak (LSM08-1856), 7.13 × 46.5 inch planks. Rows follow the door wall, about 36.87° to the back wall in the original room. The brass line marks the doorway. The layout leaves a ⅜ inch perimeter gap and aims for at least 8 inches between adjacent end joints and 8 inches of piece length. Check the actual walls and installation instructions before cutting. Tap a piece to see it on a full board: where to mark each edge, which end to measure from, and the cut angle. Diagrams are finished side up with the door side at the bottom.
- **Shopping → Prices:** Enter the shelf price per sheet, tile or stick for each active size and type. The subtotal skips incomplete lines. Prices and measurements travel with the shared plan. Flooring, tax, labor and accessories are excluded. Older plans still open, ignoring their old flooring settings and prices.

## What the numbers mean

The original working plan assumes three right angles. The 131 × 158 inch rectangle loses a 40 × 30 right triangle at the entry. Its perimeter is 558 inches and its floor is 20,098 in² (139.57 ft²). Straight walls imply a 50 inch diagonal, versus about 51 measured and 50½ from the frame and returns. The working returns are 6 and 9 inches. The joists are 94¾ inches off the floor. At that height, 52,870.5 in² of gross wall minus one 35 × 82½ inch opening leaves 49,983 in² (347.10 ft²). The 179 inch check has an unknown door endpoint; midpoint is only a hypothesis.

- **Drywall:** The planner clips panels to each face and packs their bounding rectangles into physical sheets. It tries different courses and packing orders, with 90° rotation and no saw allowance for board. Narrow rectangular offcuts can serve another wall. Notches are not reused. This is a feasible layout, not an optimum or an installation pattern. Vertical joints follow entered stud lines where possible. Verify all seam backing, joints near openings, framing direction, finish thickness, gaps and material specifications.
- **Purchases:** Wall, ceiling and box stock are independent groups. Each adds `ceil(layout × spare % / 100)` unopened units. Tile counts round up again to whole packs. The area minimum is not a purchase quantity. Offcuts exclude unopened extras. Sheet choices are planning comparisons, not a claim of availability. See [American Gypsum](https://www.americangypsum.com/products/lightroc-lightweight-gypsum-board) and [USG](https://www.usg.com/content/dam/USG/pdpmovedocuments/sheetrock-ultralight-panels-submittal-en-wb2501.pdf).
- **Beam, duct and pipes:** Heights are taped: beam 83 9/16, duct 85¼ to 85½, lowest pipe 91½ and door top 81 inches. That leaves 2 9/16 inches above the door for a box. Distances from the front wall come from the LiDAR scan, within about an inch, and are set in `survey/survey.json`. They affect counts only after you size a box. *Size the box from the scan* fills in an outline with an inch to spare around the beam, duct and pipes.
- **Front wall studs:** Centers were read from a tape in photos. The model puts a drywall seam on the doubled stud at 43 inches.
- **Ceiling:** The full-height reference conflicts with the duct. The illustrative outline is not counted as a box. Enter the outer footprint, direction and finish build-up for a measured box. The high plane then excludes the footprint; only exposed sides and the underside are added. A flat drop uses the selected height, with optional wall continuation. Tiles use balanced nominal modules, one tile per occupied piece, no offcut reuse. Verify actual tile edges, grid and suspension clearance. No grid, hangers or ceiling/soffit framing included.
- **Lumber:** The default assumes existing front and door framing, new 2×4 walls elsewhere, 16 inches on center, double top plates, treated bottom plates, 8 foot sticks, ⅛ inch between cuts and 10% spares per stock group. Studs and headers cannot be spliced. The frame is a proxy for a rough opening only. Confirm corners, laps, backing, splices, header sizing, actual stud locations, electrical access and vent locations. Fasteners and finishing supplies are excluded. These are estimates, not structural or code approval.

## Survey

`survey/survey.json` holds every measurement of the room with its source. `survey/measure.py` measures the LiDAR scans, so new questions rarely need a tape. See `AGENTS.md`.

## Build and test

Use Node.js 24 and npm. The build inlines the app, styles and fonts into `dist/index.html`; serve the full `dist` directory over HTTPS or loopback for installation and offline caching. The SVG model needs no WebGL.

```sh
npm ci
npm test
npm run build
npm start
```

Open `http://127.0.0.1:4173/`. For browser tests:

```sh
npx playwright install chromium webkit
npm run qa
QA_URL=https://arcanearts.github.io/BasementRoom/ node checks/browser.js
```

Geometry tests compare coverage, clipping, placement and stock overlap to within 0.00001 in². Display fractions round to 1/16 inch; detailed coordinates show up to three decimals. Browser tests use fresh contexts and phone-sized viewports, not physical devices. Screenshots and the printable packet go to `artifacts/` or `artifacts/live/`. The Pages workflow builds from `main`, runs the geometry and Chromium tests, and publishes only the app and original PDF.
