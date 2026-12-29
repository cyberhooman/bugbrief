# Deploy to a Fly.io Sprite

BugBrief uses **Sprites 2** and the **Box connector**. The local version works without either service. A qualifying contest entry needs a real Sprite and an active connector.

## 1. Create a dedicated workspace

Install [flyctl](https://docs.fly.io/sprites/quickstart) and sign in. Use an organization enabled for Sprites 2. Check available credit before provisioning. The commands below use the sample organization `my-org` and the new Sprite `bugbrief-demo`. Replace them with your own identifiers throughout.

```sh
fly auth login
fly sprites create -o my-org bugbrief-demo --skip-console
fly sprites info -o my-org bugbrief-demo
```

Use a dedicated Sprite with the default image, Node 22.18+ and Python 3. Registering a service called `http` replaces an existing service of that name. The helper stages files in a new directory for each run. It does not change URL visibility.

## 2. Give the Sprite access to a Box guide

1. Upload [bugbrief.json](guides/bugbrief.json) to a dedicated Box folder. Record the numeric **file ID** from its Box file URL. A folder ID is different. Keep the checkout question present for the smoke check. All questions, names and choices in this guide should be appropriate for public display.
2. In your Fly organization, open **Sprites → Connectors → Add connector → Box**. Authorize Box and grant access to the dedicated Sprite. Restrict the grant using a specific prefix or labels. Box requires broad file permissions, so a separate demo account with fictional material is preferable. Restrict request methods and paths to guide reads where available. [Fly's Box setup](https://fly.io/sprites/ecosystem/) explains these permissions.
3. Confirm the correct account is connected. The application runs the lookup inside the Sprite and sends requests through the returned gateway. Do not copy keys into the repository.

```sh
fly sprites connectors find box -o my-org -s bugbrief-demo
```

## 3. Stage a read-only demo

Run these commands from the source folder. The example file ID is `123456789`. Replace it with your guide's ID. Set `BUGBRIEF_FLY_CLI` to the executable path if your CLI is called `flyctl` instead of `fly`.

```sh
npm ci
npm run bundle
npm run sprite -- --org my-org --sprite bugbrief-demo --guide 123456789
```

The last command prints a plan without contacting Fly. To execute the reviewed plan on the dedicated Sprite, add the apply flag.

```sh
npm run sprite -- --org my-org --sprite bugbrief-demo --guide 123456789 --apply
```

The helper uploads the runtime ZIP, unpacks it, checks the real Box guide, registers the Node planner and UI on port 8080, runs a smoke check and asks Fly for the URL. The application setting `BUGBRIEF_MODE=public` disables uploads. The Sprite URL is still private on a fresh deployment. Check the service while signed in.

## Verify before sharing

- Open **Box**. Look for **Read-only guides connected**. On the checkout example, the card should say **Box guide**. If it says **Local workspace**, **Using built-in guides** or **Box guide unavailable**, the connector has not been verified.
- For a live demonstration, change the question in the same Box file without changing the file ID. After the 90-second server cache expires, refresh. The new text should appear. Restore the original guide if desired.
- Confirm the public review dialog offers ZIP, Markdown and device storage only. No account information belongs in the guide or example files.
- When you are ready to publish the read-only workspace, use Fly's separate URL command. Only run this on the dedicated demo Sprite.

```sh
fly sprites config update -o my-org bugbrief-demo --url-auth public
fly sprites info -o my-org bugbrief-demo
```

Use the actual HTTPS origin printed by Fly without a trailing slash in the command below. Open that URL in a signed-out browser as well.

```sh
node scripts/smoke.mjs https://YOUR-DEMO.sprites.app public
```

To close public access later, switch URL authentication back to Sprite access and confirm the signed-out browser requires a login. This keeps the deployed files. See [Fly's URL configuration reference](https://docs.fly.io/flyctl/cmd/fly_sprites_config_update).

```sh
fly sprites config update -o my-org bugbrief-demo --url-auth sprite --private-access admins
```

## Optional private Box archive

Use a **different, private Sprite** restricted to trusted admins, with the Box connector configured. Never expose that service publicly. Fly's private URL authentication protects access. The application's origin check is an additional guard, not authentication.

Set a dedicated non-root folder ID for archives and the exact private HTTPS origin you will browse. Replace all sample IDs and names before applying. The command works in preview mode until you append `--apply`.

```sh
npm run sprite -- --org my-org --sprite bugbrief-private --guide 123456789 --folder 987654321 --origin https://bugbrief-private-example.sprites.app
```

Select **Review & export → Box** only after inspecting the final report. The server forwards the ZIP to the fixed folder with a random file name. Existing files are never replaced. People with access to the destination folder may see the report. A failed upload can be ambiguous. Check the folder before trying again.

## How the integration works

- [Connector discovery](https://docs.fly.io/sprites/sprites-2/connectors) uses `sprite-env connectors find box` and `connector.gateway_base_url`. The gateway supplies the service credential.
- The app reads one [Box file](https://developer.box.com/reference/get-files-id-content) through `2.0/files/FILE_ID/content`. It validates a guide of up to 16 KiB. A missing or invalid guide switches to the built-in questions and flags the issue in the UI.
- Private uploads follow the [Box multipart format](https://developer.box.com/reference/post-files-content) and the [Sprites upload route](https://community.fly.io/t/box-connector-enable-file-upload-and-version-endpoints/29168). The fixed destination and name precede the file part.
- [Fly's file transfer reference](https://docs.fly.io/flyctl/cmd/fly_sprites_file_push) covers staging the prebuilt ZIP. [Fly's service registration reference](https://docs.fly.io/flyctl/cmd/fly_sprites_services_register) covers environment variables, working directory and ports. Use `fly sprites info` to inspect the actual URL.
