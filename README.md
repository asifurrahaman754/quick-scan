# Question Scanner

Scan textbook questions, extract the text on your device, and continue in ChatGPT, Google Gemini or Google Search. Built for students preparing for Bangladesh government job exams.

It is a static website and installable PWA. There is no backend, account, API key, analytics or paid service. OCR runs in the browser with Tesseract.js, in Bengali and English.

## Setup

Requires Node.js 20.9 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

The service worker is only active in production builds, so installation and offline use can't be tested with `npm run dev`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Static export to `out/`, including the service worker |
| `npm start` | Serves `out/` at http://localhost:3000 |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run test:e2e` | End-to-end checks with real OCR against `out/`. Needs Chrome or Edge, and a build first |

`dev` and `build` copy the OCR engine and language files from `node_modules` to `public/ocr/`, so nothing is loaded from a CDN.

## Deployment

Run `npm run build` and upload the contents of `out/` to any static host (Netlify, Cloudflare Pages, GitHub Pages, Nginx, S3).

- **HTTPS is required.** Without it, browsers disable service workers, installation and the clipboard API. `localhost` is exempt.
- **Sub-paths**, such as `https://user.github.io/question-scanner/`, need the path at build time: `NEXT_PUBLIC_BASE_PATH=/question-scanner npm run build`. In PowerShell: `$env:NEXT_PUBLIC_BASE_PATH="/question-scanner"; npm run build`.
- On GitHub Pages, add an empty `.nojekyll` file, or the `_next` folder is ignored.
- Serve `sw.js` with `Cache-Control: no-cache`. Files in `_next/static/` and `ocr/` have versioned paths and can be cached for a long time.

Open tabs show **Update now** when a new version has been deployed.

## Installing the app

- **Android (Chrome):** tap **Install app** in the header, or browser menu → **Install app** / **Add to Home screen**.
- **iPhone and iPad:** open in Safari → **Share** → **Add to Home Screen**.
- **Desktop (Chrome, Edge):** use the install icon in the address bar.

## Offline OCR

1. Open the app once while online.
2. Go to **Settings → Offline OCR → Download for offline use** (about 8 MB). A first scan in Bengali + English downloads the same files.
3. Wait for **Offline OCR is ready**. It appears only once the app and every OCR file are confirmed to be in the cache.

Scanning, editing, history and settings then work offline. Research destinations still need internet.

## How research works

- **ChatGPT:** opens with the prepared prompt filled in; you press send. The prompt travels in the link, so OpenAI receives it when the page opens. It is also copied, in case the box is empty.
- **Gemini:** has no supported way to fill in a prompt, so the app copies it and opens the site. You paste and submit it.
- **Google Search:** the question text is sent to Google in the search URL. Text over about 40 words opens a picker, so you can choose one question.
- **Saved destination:** used automatically after each scan. Browsers usually block new tabs that open without a recent tap, so scans longer than a few seconds end with one **Continue to …** button.

## Privacy

Images are processed on the device and never uploaded. Selected images are kept in the browser until the scan finishes, so they survive if the phone closes the app while the camera is open; they are then deleted. The text of the 5 most recent scans is kept in local history (`MAX_SESSIONS` in `src/lib/storage.ts`); older scans are deleted automatically.

## Code layout

| Path | Contents |
| --- | --- |
| `src/components/` | UI by feature; `app-shell.tsx` connects the workflow |
| `src/hooks/` | State for images, OCR, sessions, preferences and the PWA |
| `src/lib/` | Logic without UI: OCR engine, image processing, storage, clipboard, navigation, question detection |
| `src/constants/` | Prompt presets, destinations, OCR file locations |
| `public/sw.js` | Service worker template, completed by `scripts/build-sw.mjs` |
| `scripts/` | OCR file copy, service worker build, icons, static server, end-to-end checks |

When upgrading `tesseract.js`, also update `OCR_ASSET_VERSION` in `src/constants/ocr-assets.ts`. The build stops if they differ.

## Known limitations

- Filling in the ChatGPT prompt uses `?prompt=`, which works but isn't documented by OpenAI and could stop. Very long prompts (about 1,500 Bengali characters or more) are only copied, and need pasting.
- Upside-down and sideways pages are corrected automatically, but take two to three times as long. Rotate a page yourself if its text still comes out wrong.
- To leave out a page header, background or facing page, open the image and use **Crop**. The original photo is kept, so a crop can be changed or reset until the scan finishes.
- Reading order is rebuilt from word positions. Option grids, simple tables and two-column pages work; three or more columns, or very tilted pages, can still come out of order.
- OCR accuracy depends on the photo. Blur, curved pages, handwriting, equations and decorative fonts reduce it. Check the text before researching.
- Question detection is best effort and relies on numbers such as `1.`, `২)` or `প্রশ্ন ৩:`.
- Whether a link opens the ChatGPT or Gemini app or the website is decided by the operating system.
- Browsers don't report whether camera access was denied or the camera was just closed, so the app shows the same hint for both.
- HEIC files are not supported directly. iPhones normally convert photos to JPEG when they are selected.
- Browsers can clear local data when storage is low. On iOS this can also happen after weeks without use if the app isn't installed.
