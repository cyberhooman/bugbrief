# BugBrief AI

**One tap. Two receipts. Did I pay twice?**

BugBrief is a personal QA assistant. It compares a report with cases you approved, asks you to check the detail that separates them and proposes who should investigate next. One matching order and identical references point to email delivery. Two matching orders need a checkout review. Both reports leave payment status unverified.

[Try the live Sprite](https://bugbrief-demo-catr6.sprites.app) · [Watch the one-minute demo](https://github.com/cyberhooman/bugbrief/raw/refs/heads/main/showcase/BugBrief-demo.mp4) · [Captions](showcase/BugBrief.srt) · [Example report ZIP](showcase/BugBrief-example.zip) · [Phone layout](showcase/BugBrief-mobile.png)

![BugBrief workspace showing a message, a masked inbox, a checkout follow-up and an editable draft](showcase/BugBrief-desktop.png)

## What changes when I edit Box?

In "Duplicate receipts", choose "One order". The first guide asks about order numbers. We changed a single rule in the same Box file and the running Sprite returned a question about arrival times. Both screenshots came from the same running app, without a rebuild.

| Box guide v1 · current | Box guide v2 · change tested |
| --- | --- |
| ![Compare the order numbers](showcase/Box-v1.png) | ![Compare the delivery times](showcase/Box-v2.png) |

We restored v1 for the [public demo](https://bugbrief-demo-catr6.sprites.app). Open "Box" to see the active edition, case count and the request sent to the Sprite. The public workspace reads only the fictional sample file. Its Box archive feature is disabled.

## Run it locally

Use Node.js 24 and npm. No API keys are needed.

```sh
npm ci
npm run build
npm start
```

Open [the workspace](http://127.0.0.1:4173). To use the prebuilt copy instead, extract `release/BugBrief-app.zip` and follow [Quick start](QUICKSTART.md). Generate the ZIP with `npm run bundle`.

## Take the one-minute tour

1. Start with "Duplicate receipts". Click "View evidence". Three example reports have the same symptom. Two showed one order and one showed two.
2. Choose "Two orders → Both match". The report flags a possible duplicate order. Open "View evidence" again to see why two comparisons were set aside.
3. Change to "One order → Same number → Only once". The lead shifts to email delivery. Try "Not checked → Can’t check" for a report that leaves the count open. Select "Steps to reproduce" to check the source.
4. Click "Box" to inspect the casebook edition and the exact request to the planner.
5. In "Review masks", cover the store names. In "Review & export", check the report and image. Download and extract the ZIP to see `report.html`, `report.md` and `evidence.png` together.
6. Try "New brief". Paste English feedback or add a PNG, JPEG or WebP. The reader can propose a visible error or two receipt messages. You decide whether to use the suggestion.

One order with the same number points to a repeat email. The next step goes to the notifications team.

![Finished report for two receipts and one order, with the store names masked in the inbox](showcase/BugBrief-result.png)

The Box panel shows the edition in use and the exact request sent to the Sprite.

![Box connection panel with 16 approved cases and the planner request](showcase/BugBrief-box.png)

## Build a personal case history

"Save brief" stores a reviewed snapshot locally. In "Saved briefs → Manage history", choose useful reports, inspect their observation labels and approve the selection. "Use selected cases" replaces the 16 fictional examples on this browser. Clear all selections to return to examples. Deleting a snapshot removes it from local comparisons.

"Download for Box" creates a new JSON file without uploading it. It contains the default guide, the selected topic and observation codes, fresh case numbers and an edition number. It omits saved report text, dates, names, source IDs and files. Review the codes before sharing. In a public workspace, visitors can see these observations and the guide. Use only examples cleared for that audience. For a custom Box guide, copy only the reviewed records into the existing guide and increment its edition.

## What the agent does

| Component | Responsibility |
| --- | --- |
| Browser | A small multinomial Naive Bayes classifier, trained on the labelled phrases in this repository, works with parsing rules to sort sentences. You can open a draft section to see its source and override it. |
| Screenshot reader | Tesseract.js runs an English LSTM in a browser worker. Word coordinates locate possible identifiers. Manual rectangles and automatic masks become solid pixels on a fresh PNG canvas. |
| Planner | The Sprite selects a question using the topic and completion flags. It indexes approved reports by symptom, counts prior checkout outcomes and returns only the relevant topic with its checks. The browser ranks shared observations, sets aside contradictions and follows the check for the selected answer. |
| Box connector | One versioned JSON file changes comparison cases, questions and checkout decision rules without shipping a new app. Private deployments can save one reviewed ZIP to a fixed Box folder. The public demo has no write endpoint. |
| Local library | Reviewed snapshots use IndexedDB. Overlap among significant words flags possible repeat reports on this device. No automatic merge or filing occurs. |

In local mode the same planner uses [the bundled guide](guides/bugbrief.json). A browser-only build can also run the fallback planner. The two paths are tested against all 512 combinations of eight topics and six flags. See [Fly.io deployment](DEPLOY.md) for the connector setup and the checks to run on a live Sprite.

## Data and limitations

- The planner's request is as small as `{"topic":"checkout","known":15}`. The first five flags, in order, stand for actual result, steps, expected result, environment and frequency. The sixth records that the guide question has been answered. The request discloses the topic and which fields are present.
- No free-form report text, screenshot pixels or filenames are sent to the planner. Fonts and OCR assets come from the app origin. The public demo exposes published questions, choices and case labels. Case references in reports are opt-in. They identify an edition and can change between editions. Use only material you intend to share.
- The detector handles common patterns such as emails, phones and reference numbers. Mark other phrases with `[[double brackets]]`. Select a span and choose "Mask selection" to remove it from the working note. Inspect faces, names, addresses, small text and unusual formatting yourself. OCR and classification can make mistakes.
- The example screenshots are fictional fixtures with known mask coordinates. Real uploads run OCR. The browser limits inputs to 12 MB and re-renders images with a longest side of at most 2,200 pixels.
- "Copy Markdown" places the current draft text directly on the clipboard. ZIPs contain only the reviewed fields and the included, flattened PNG. The original note, input image file, OCR output and source links are excluded. In a private deployment, choosing Box sends the approved ZIP through the server to the configured folder.
- A saved brief is a snapshot in this browser profile. Clearing site data removes it. The active source note is held in memory. No cross-device synchronization or cloud model is required.

## Development

| Command | Result |
| --- | --- |
| `npm run dev` | Frontend development server with built-in questions |
| `npm run check` | Production build, type checks and Node tests |
| `npm run test:browser` | Real browser workflow, OCR, pixel checks, screen widths, automated accessibility checks and a simulated Box guide change |
| `npm run verify` | Full check, browser tests, ZIP build and clean extraction test |
| `npm run demo` | Capture the real UI and render a captioned MP4 with FFmpeg |

Browser tests use Playwright Chromium or locally installed Chrome. Run `npx playwright install chromium` if neither is present. Video rendering needs FFmpeg on PATH. The included video combines a walkthrough of the public Sprite with the two captured Box checks above and original synthetic narration. By default `npm run demo` uses a local server. To record against a public Sprite, set `BUGBRIEF_DEMO_ORIGIN` to its HTTPS origin with the v1 sample file active. The comparison in that mode uses the saved `showcase/Box-v1.png` and `Box-v2.png` captures. To render with your own narration, set `BUGBRIEF_VOICEOVER` to a matching 59.5-second audio file. Otherwise the script creates a separate silent, captioned version.

The checkout workflow uses explicit rules. It has no access to a store, an order ledger or payment records. The other six topics have simpler guides. The [14 feedback regressions](tests/feedback.json) use synthetic examples selected to exercise specific errors. Passing them does not measure accuracy on unfamiliar reports.

The browser suite uses synthetic data. The Box tests use simulated responses, including a modified guide and a private upload. We also checked the [live service](https://bugbrief-demo-catr6.sprites.app) in a signed-out browser, including the two checkout outcomes and read-only export options. Run the [deployment checks](DEPLOY.md#verify-before-sharing) to verify your own instance.

## Credits

Built for [Fly.io Hack-mas](https://fly.io/hackmas/) with React, Vite, Lucide, Tesseract.js, fflate, DM Sans, Newsreader and IBM Plex Mono. The build generates third-party notices in `dist/ocr/attributions.txt`. The walkthrough uses a fictional checkout and narration generated with OpenAI Sound.
