# Oreka Label Dispatcher

A Windows desktop app for designing barcode labels and printing them on TSC printers that use TSPL.

**Current state:** the app prints four labels, Watalappan, Watalappan (Loku), තැටි (Dates) and තැටි (Price), on 50 mm round stock. The label designer and Excel import come later. Printing has not been tested on a real printer yet.

## Run the app

You need [Node.js](https://nodejs.org) 22.12 or newer.

```
npm install
npm run dev
```

`npm install` also downloads Electron, so it needs an internet connection.

The app runs on Windows, and on macOS for development. USB printing works only on Windows.

## Open with a double-click

These versions do not need Node.js or a terminal.

- **Windows:** on GitHub, open **Releases**, download the setup `.exe` from the latest release and run it. It adds a desktop shortcut. The installer is not signed, so Windows may warn about it: click **More info**, then **Run anyway**.
- **Mac:** run `npm run dist:mac`, then open **Oreka Label Dispatcher** in `dist/mac-arm64/`. You can drag it to Applications.

GitHub builds the installer only when a tag starting with `v` is pushed. When the build is done, it creates a release with the installer attached. Commit your changes first, then run:

```
npm version patch
git push --follow-tags
```

`npm version patch` raises the version number, commits it and creates the matching tag, such as `v0.1.1`. GitHub does not run the tests, so run `npm test` first.

## Print a label

1. Under **Choose a label**, click the picture of the label.
2. Fill in **Label details**. **Set to today** fills in the manufacture date. Entering a manufacture date also sets the expiry date to 1 month later, which you can still change. The app remembers the last values of each label, so check the dates every time.
3. The printer in use is shown at the bottom left. To choose or change it, click **Printer settings**, then **Save**:
   - **Network:** enter the printer's IP address. The port is normally 9100.
   - **USB (Windows printer):** choose the printer. Its Windows driver must be installed.
   - Set **Resolution** to match the printer (203, 300 or 600 dpi). A wrong value prints at the wrong size.
4. Click **Print**.

**Previous entries** lists the values you printed or exported before with this label, newest first. Click one to use it again. The app keeps the last 1,000 per label.

"Sent to printer" means the data was sent. Check that the label really came out.

### Without a printer

These are under **More printer actions**, at the top right:

- **Print to virtual printer** saves the exact printer data as a `.prn` file. **Open virtual printer folder** shows the files.
- **Export .prn** saves the same data to a place you choose.

## Test a real printer

Load the 50 mm round roll, then print the label over both network and USB.

- [ ] The text and ring are black on white, not white on black
- [ ] The ring measures 47 mm across, within 0.5 mm, and is centred on the label
- [ ] The barcode scans and returns the number you typed
- [ ] The Sinhala text is readable
- [ ] Network and USB give the same result

If everything is shifted, adjust **Offset X** and **Offset Y** in **Printer settings**. The 3 mm gap between labels is an example value and may not match your roll.

## Change the fixed text

The designs are in [resources/templates/](resources/templates/), one file per label. Positions and sizes are in millimetres.

## Development

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app and reloads on changes |
| `npm run build` | Builds the app into `out/` |
| `npm start` | Runs the built app |
| `npm run dist:mac` | Builds the Mac app into `dist/` |
| `npm run dist:win` | Builds the Windows installer into `dist/`. Run it on Windows |
| `npm run typecheck` | Checks types |
| `npm run lint` | Checks code style |
| `npm test` | Runs the unit tests |
| `npm run test:e2e` | Builds the app and tests it in a real window |

The full build plan is in [Spec/01. Requrement.md](Spec/01.%20Requrement.md).
