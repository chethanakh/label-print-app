# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

Milestone M1 is built and waiting for the user's hardware test (section 12 of the spec). Do not start M2 until the user reports the results. The source of truth is the build spec, [Spec/01. Requrement.md](Spec/01.%20Requrement.md) (the filename is misspelled and contains spaces, so quote it in shell commands). Read the relevant section before implementing anything; this file only summarises it.

The app ships four labels in `resources/templates/`, `watalappan`, `watalappan-loku`, `tati-dates` and `tati-price` (all 50 mm round). The user spells the last two තැටි in the app. At the user's request the Master Label, the test page and the other seed stocks were removed from the app; the Master Label survives as a fixture in `tests/fixtures/` because it guards the M1 acceptance values. The user approved these additions to the section 4 model: `LabelStock.shape`, the `circle` element and `curve` on text. A small input form was also brought forward from M3.

Settings, the last typed field values and earlier entries (`history`) are kept in a JSON file. The field keys `MFD` and `EXP` have a meaning: setting `MFD` also sets `EXP` to one month later (`src/core/dates.ts`). SQLite, Konva, Zustand and SheetJS are not installed yet; they arrive with the milestones that need them.

## Commands

```
npm run dev          # run with hot reload
npm run build        # production build into out/
npm run typecheck
npm run lint
npm test             # unit tests (Vitest)
npm run test:e2e     # builds, then drives the real app (Playwright)
npx vitest run tests/core/label.test.ts -t "golden"   # one file, or one test by name
npm run dist:mac     # double-click Mac app in dist/
npm run dist:win     # Windows installer; run on Windows (GitHub Actions does this when a v* tag is pushed)
UPDATE_GOLDEN=1 npm test    # rewrite tests/golden after an intended TSPL change
```

TypeScript stays on 6.x until `typescript-eslint` supports 7.

## What is being built

A Windows 10/11 desktop app for designing barcode labels and printing them on TSC printers using TSPL, one at a time or in batches from Excel/CSV. The stack (spec section 2) is Electron + Vite, React, strict TypeScript, Tailwind, Konva, Zustand with Immer patches, Zod, `bwip-js`, `better-sqlite3`, SheetJS and `koffi`, tested with Vitest and Playwright. Install SheetJS from its official distribution, not the outdated npm `xlsx` package.

## Working rules from the spec

- Build the milestones in section 12 in order, and only start one when the previous one meets its acceptance criteria. **Stop after M1** for the user's hardware test.
- After each milestone, run typecheck, lint and tests, then report what works and what does not.
- Never claim that printing works on real hardware. The user runs those tests.
- Ask before adding a major dependency or changing the data model (section 4).
- If the spec conflicts with the TSC TSPL manual (linked in section 13), follow the manual and tell the user.
- Section 14 lists open questions (printer model, dpi, real gaps, Code 39 vs 128, PDF417 content). Keep the assumed defaults as settings, and do not invent a PDF417 data format.

## Architecture

```
Template + record -> resolve fields -> layout in printer dots -> DrawOp[] -> screen preview
                                                                         -> TSPL Buffer
```

- **One `DrawOp[]` feeds both the preview and TSPL.** Neither may calculate its own sizes; this is what keeps the screen and the printed label the same.
- `src/core` is pure TypeScript with no Electron, React or DOM imports. It holds units, model, data, layout, transform, TSPL and validation logic.
- `src/main` owns the database, files, sockets and printing. `src/renderer` reaches them only through the typed API in `src/preload`, and main validates every IPC payload with Zod. Keep `contextIsolation` and `sandbox` on and `nodeIntegration` off.
- Templates store millimetres. Conversion to dots happens only in `layout.ts`, and every `DrawOp` value is a whole dot.
- `tests/golden/` holds the expected TSPL files.

## Easy to get wrong

- **Rotation (section 8):** `DrawOp` boxes describe the final box after rotation, but TSPL barcodes rotate around their start point, so the box must be converted to an anchor. Apply column and printer offsets after rotation.
- **TSPL is binary:** build a `Buffer`, not a string, with CRLF line endings. `BITMAP` width is in bytes, and `BOX` takes end coordinates.
- **Only Code 39 uses the printer's native `BARCODE` command.** Code 128, 2D codes, text and images are rendered by the app as bitmaps, with whole-dot modules and no anti-aliasing or scaling.
- **`BITMAP` erases what is under it**, so `mergeBitmaps` joins overlapping bitmaps before both preview and TSPL.
- **Bitmap polarity** (`0` = black) is unconfirmed until the hardware test. Keep it in the single `BLACK_BIT` constant.
- **Barcodes never stretch freely:** resizing changes the module width in whole dots.
- **User data reaches TSPL only through the escaping function**, which also rejects control characters.
- **Serial numbers** are reserved in a database transaction before sending and never reused, even after a failed print. Previews must not consume them, and reprints use the original stored values.
- **Job status** says "Sent to printer", never "Printed". Do not retry automatically after a partial send, because it may print duplicates.
- **Excel/CSV cells** are read as displayed text so that leading zeros survive.
