# Label Print

A Windows desktop app for designing barcode labels and printing them on TSC printers that use TSPL.

**Current state: milestone 1.** The app previews and prints a sample Master Label and a printer test page. The label designer, Excel import and installer come in later milestones. Printing has not been tested on a real printer yet.

## Run the app

You need [Node.js](https://nodejs.org) 22.12 or newer.

```
npm install
npm run dev
```

`npm install` also downloads Electron, so it needs an internet connection.

The app runs on Windows, and on macOS for development. USB printing works only on Windows.

## Print a label

1. Under **Label**, choose **Master Label** or **Test page**.
2. Under **Printer**, choose a connection:
   - **Network:** enter the printer's IP address. The port is normally 9100.
   - **USB (Windows printer):** choose the printer. Its Windows driver must be installed.
3. Set **Resolution** to match the printer (203, 300 or 600 dpi). A wrong value prints at the wrong size.
4. Click **Print**.

"Sent to printer" means the data was sent. Check that the label really came out.

### Without a printer

- **Print to virtual printer** saves the exact printer data as a `.prn` file. **Open virtual printer folder** shows the files.
- **Export .prn** saves the same data to a place you choose.

## Test a real printer

Load a 4 x 6 inch or 100 x 50 mm roll, choose **Test page** and the matching label size, and print it over both network and USB. Then print the Master Label on a 4 x 6 inch roll.

- [ ] The square is solid black, not white
- [ ] The ruler measures 50 mm from outer edge to outer edge, within 0.5 mm
- [ ] The border is fully visible and not cut off
- [ ] Every barcode scans: `TEST123` twice on the test page, and `P123-4545`, `Q210000`, `VJ0759Y0`, `KXAXR97298` and `4S074984123` on the Master Label
- [ ] Network and USB give the same result

If everything is shifted, adjust **Offset X** and **Offset Y**. The 3 mm label gap is an example value and may not match your roll.

The PDF417 code on the Master Label holds placeholder text until the customer's data format is known.

## Development

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app and reloads on changes |
| `npm run build` | Builds the app into `out/` |
| `npm start` | Runs the built app |
| `npm run typecheck` | Checks types |
| `npm run lint` | Checks code style |
| `npm test` | Runs the unit tests |
| `npm run test:e2e` | Builds the app and tests it in a real window |

The full build plan is in [Spec/01. Requrement.md](Spec/01.%20Requrement.md).
