# BugBrief AI

**One tap. Two receipts. Did I pay twice?**

An inbox can prove two messages arrived. To find out how many orders exist, you need to check order history. BugBrief asks you to check, then turns your answer, the original message and a reviewed screenshot into a bug report.

[Watch the 50-second local walkthrough](showcase/BugBrief-demo.mp4) · [Captions](showcase/BugBrief.srt) · [Example report ZIP](showcase/BugBrief-example.zip) · [Phone layout](showcase/BugBrief-mobile.png)

![BugBrief workspace showing a message, a masked inbox, a checkout follow-up and an editable draft](showcase/BugBrief-desktop.png)

## Run it locally

Use Node.js 24 and npm. No API keys are needed.

```sh
npm ci
npm run build
npm start
```

Open [the workspace](http://127.0.0.1:4173). To use the prebuilt copy instead, extract `release/BugBrief-app.zip` and follow [Quick start](QUICKSTART.md). Generate the ZIP with `npm run bundle`.

## Take the one-minute tour

1. Start with **Duplicate receipts**. Click **Steps to reproduce** in the preview to check the wording that produced all three steps.
2. Select **One order**, then **Only once**. See the different facts land in context and frequency.
3. Click **Box** to see the topic and completion flags used to choose the next question.
4. Open **Review masks**. Cover the two store names, leaving the timestamps visible. Apply the masks.
5. Choose **Review & export**. Check the draft and image. Download the ZIP and extract it to read `report.html`, `report.md` and `evidence.png` together.
6. Try **New brief**. Paste your own English feedback or add a PNG, JPEG or WebP screenshot. The OCR reader can offer an error message for you to confirm. Raw notes are never required.

## What the agent does

| Component | Responsibility |
| --- | --- |
| Browser | A small multinomial Naive Bayes classifier, trained on the labelled phrases in this repository, works with parsing rules to sort sentences. You can open a draft section to see its source and override it. |
| Screenshot reader | Tesseract.js runs an English LSTM in a browser worker. Word coordinates locate possible identifiers. Manual rectangles and automatic masks become solid pixels on a fresh PNG canvas. |
| Planner | The Node service on the Sprite chooses the next question using the supplied topic and a completion bitmask. It inserts the relevant guide question at the right point, then reevaluates when you answer. |
| Box connector | A single published guide file lets you change questions and choices without shipping a new app. Private deployments can save one reviewed ZIP to a fixed Box folder. The public demo has no write endpoint. |
| Local library | Reviewed snapshots use IndexedDB. Overlap among significant words flags possible repeat reports on this device. No automatic merge or filing occurs. |

In local mode the same planner uses [the bundled guide](guides/bugbrief.json). A browser-only build can also run the fallback planner. The two paths are tested against all 512 combinations of eight topics and six flags. See [Fly.io deployment](DEPLOY.md) for the connector setup and the checks to run on a live Sprite.

## Data and limitations

- The planner's request is as small as `{"topic":"checkout","known":15}`. The first five flags, in order, stand for actual result, steps, expected result, environment and frequency. The sixth records that the guide question has been answered. The request discloses the topic and which fields are present.
- No free-form report text, screenshot pixels or filenames are sent to the planner. Fonts and OCR assets come from the app origin. The public demo exposes the published guide questions and choices. Use only material you intend to share.
- The detector handles common patterns such as emails, phones and reference numbers. Mark other phrases with `[[double brackets]]`. Select a span and choose **Mask selection** to remove it from the working note. Inspect faces, names, addresses, small text and unusual formatting yourself. OCR and classification can make mistakes.
- The example screenshots are fictional fixtures with known mask coordinates. Real uploads run OCR. The browser limits inputs to 12 MB and re-renders images with a longest side of at most 2,200 pixels.
- **Copy Markdown** places the current draft text directly on the clipboard. ZIPs contain only the reviewed fields and the included, flattened PNG. The original note, input image file, OCR output and source links are excluded. In a private deployment, choosing Box sends the approved ZIP through the server to the configured folder.
- A saved brief is a snapshot in this browser profile. Clearing site data removes it. The active source note is held in memory. No cross-device synchronization or cloud model is required.

## Development

| Command | Result |
| --- | --- |
| `npm run dev` | Frontend development server with built-in questions |
| `npm run check` | Production build, type checks and Node tests |
| `npm run test:browser` | Real browser workflow, OCR, pixel checks, screen widths, automated accessibility checks and a simulated Box guide change |
| `npm run verify` | Full check, browser tests, ZIP build and clean extraction test |
| `npm run demo` | Capture the real UI and render a captioned MP4 with FFmpeg |

Browser tests use Playwright Chromium or locally installed Chrome. Run `npx playwright install chromium` if neither is present. Video rendering needs FFmpeg on PATH. The included video has an original synthetic voiceover. To render with your own narration, set `BUGBRIEF_VOICEOVER` to a matching 50.5-second audio file. Otherwise the script creates a separate silent, captioned version.

The browser suite uses synthetic data. The Box tests use simulated responses, including a modified guide and a private upload. They do not attest to a live Fly.io deployment. The deployed service has its own [verification step](DEPLOY.md#verify-before-sharing).

## Credits

Built for [Fly.io Hack-mas](https://fly.io/hackmas/) with React, Vite, Lucide, Tesseract.js, fflate, DM Sans, Newsreader and IBM Plex Mono. The build generates third-party notices in `dist/ocr/attributions.txt`. The walkthrough uses a fictional checkout and narration generated with OpenAI Sound.
