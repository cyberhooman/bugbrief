# Start BugBrief AI

Use a current Node.js 24 installation. The prebuilt package includes the browser app, fonts, English OCR and local planner.

1. Extract the entire ZIP into a new folder. On Windows, double-click **Start BugBrief.cmd**. On other systems run `node scripts/launch.mjs` from that folder.
2. Visit [your local workspace](http://127.0.0.1:4173). Keep the server window open while you work. Press Ctrl+C there to stop it.
3. Start with **Duplicate receipts**. Pick **One order**, then **Only once**. Select **Steps to reproduce** in the preview to see the source quote.
4. Open **Review masks**. Drag across the two store names and apply the masks. In **Review & export**, check the image and report before downloading.
5. Extract the exported ZIP before opening `report.html` so the screenshot appears. The same folder contains Markdown for your issue tracker.

Choose **New brief** to try your own notes. English works best. Use double brackets around any phrase you want hidden in the draft. The classifier can misunderstand sentences and the screenshot reader can miss identifiers. Check every field and mask before sharing. Use the screenshot exclusion option if unsure.

The local server listens only on this computer. Ordinary use requires no account, network service or access key. A saved brief stays in the current browser profile on this origin until you delete it or clear site storage. Download a copy if you need to keep it. Original drafts are held in the current page. Refreshing returns to the example.

For an online workspace, see the Sprite deployment guide in the source project. Third-party notices are in `dist/ocr/attributions.txt`.
