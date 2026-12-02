A platform for cookbooks: everybody can create recipes or import them from a link, edit cookbooks together with others and copy the recipes of others into their own cookbook. All content is public and licensed under CC BY-SA 4.0. The spec is in [`docs/spec-mehrbenutzer.md`](docs/spec-mehrbenutzer.md), what is still to do before the start in [`docs/todo.md`](docs/todo.md).

Recipes are stored in Postgres (Neon) and the images in Vercel Blob. People sign in with a link by mail or with a passkey (Better Auth), mails are sent through Scaleway Transactional Email.

## Getting Started

```bash
cp .env.example .env
podman compose up -d        # starts Postgres
yarn db:migrate             # creates the tables
yarn dev
```

Open [http://localhost:5173/anmelden](http://localhost:5173/anmelden) and sign in. Without `SCW_SECRET_KEY` no mail is sent, the sign-in link is printed in the console instead. To use the admin area locally, make your account an admin:

```sql
update users set role = 'admin' where username = '<your username>';
```

In production the admin area needs a sign-in with a passkey, locally a link by mail is enough.

Locally there is no Vercel Blob: when `BLOB_READ_WRITE_TOKEN` is empty, images are stored in `.data/blob` and served from `/dev-blob/…`.

To copy the people, cookbooks and recipes of production into the local database:

```bash
vercel env pull --environment=production .env.production.local
SOURCE_POSTGRES_URL=<POSTGRES_URL from that file> yarn seed:from-prod
```

## Tests

`yarn test` runs the unit tests. Tests named `*.db.test.ts` need a Postgres server and only run with `TEST_POSTGRES_URL`, e.g. `TEST_POSTGRES_URL=postgres://cookbook:cookbook@localhost:5432/cookbook yarn test`. Each test file creates and drops its own database. The GitHub workflow starts a Postgres for them.

## Database changes

Change `src/lib/server/db/schema.ts`, then run `yarn db:generate` to create a migration in `drizzle/`. Production and preview deployments run the migrations during the Vercel build. Previews must therefore always use their own database branch, never the production database.

## Addresses

| Path                       | Page                                                 |
| -------------------------- | ---------------------------------------------------- |
| `/`                        | Search over all recipes, popular and new recipes     |
| `/@username`               | All recipes of a person, filterable by cookbook      |
| `/@username/cookbook`      | A cookbook, `…/einstellungen` for its editors        |
| `/@username/cookbook/pdf`  | The cookbook as PDF, for everybody signed in         |
| `/rezept/{id}/{title}`     | A recipe, `…/bearbeiten` and `…/verlauf` for editors |
| `/neu`                     | Create a recipe or import it from a link             |
| `/anmelden`, `/willkommen` | Sign in or register, choose a username               |
| `/konto`                   | Account, passkeys, export, deletion                  |
| `/wochenplan`              | The private week planner, `…/2026-49` for a week     |
| `/einkaufsliste?…`         | Signed shopping list of a week planner for Bring!    |
| `/einladung/{token}`       | Join a cookbook or a week planner                    |
| `/widerspruch/{case}`      | Appeal against a decision of the moderation          |
| `/admin`                   | Moderation and administration, admins with passkey   |

Former usernames and cookbook slugs redirect, as do `/username` without `@` and the old `/recipe/…` links.

## How changes go live

The public pages use Vercel ISR: they are rendered once and then served from the cache. They must never depend on the session (`src/routes/isr.test.ts` checks that), the browser loads everything personal from `/api/me`. After a change, the affected pages are revalidated: the recipe, its cookbook, the profiles of all editors and the home page (`src/lib/server/affectedPaths.ts`). The pages never expire on their own. If revalidation fails, they are updated by the next weekly cache warm-up.

Every deployment starts with an empty cache. Therefore `/api/warm-cache` renders the home page, the profiles and the newest recipes after every production deployment (`.github/workflows/warm-cache.yml`) and once a week as Vercel cron (`vercel.json`). All other pages render on their first visit.

## Week planner

`/wochenplan` plans recipes, links and notes on the days of a week (spec: [`docs/spec-wochenplan.md`](docs/spec-wochenplan.md)). It is the only private part of the site: only the members of a plan see it, it is rendered per request, never cached, and not tracked. A plan is created with its first entry and shared by invitation like a cookbook.

- Entries are saved one by one through `/api/wochenplan/eintraege`, so two people can plan at the same time. Removed entries keep `deleted_at` for „Rückgängig“, the nightly job deletes them after a day.
- For a link the server reads title and image of the page (`src/lib/server/linkPreview.ts`) and stores only the address of the image. `/api/wochenplan/bild` fetches and shrinks it to a 160 px WebP, cached by the CDN for a week and never stored. The address is signed with `BETTER_AUTH_SECRET`, so the route only loads images found when a link was planned. Only public addresses are fetched, no `localhost` or private networks.
- The home page shows „Heute: …“ for signed-in people, loaded in the browser from `/api/wochenplan/heute` with the day of the browser.
- „Einkaufsliste“ sends the ingredients of the rest of a week to Bring! (`src/lib/server/shoppingList.ts`). Bring! has no API to send items, it loads a page with a schema.org recipe like our recipe pages. `/einkaufsliste?…` is that page: the shopping list of a plan and some days, without login but signed with `BETTER_AUTH_SECRET` and valid for 7 days. `/wochenplan/einkaufsliste` checks the membership, signs the address and redirects to the import of Bring!. Ingredients of recipes come from the database, those of links are read with title and image when a link is planned and stored with the entry. The list adds up the same ingredients and scales dishes counted in servings to the number of people of the plan.

## Cookbook as PDF

`/@username/cookbook/pdf` creates a book of all visible recipes of a cookbook: cover, table of contents by category, one A4 page per recipe (long recipes continue on the next page) and a page with the license and the image credits. It is rendered with [Typst](https://typst.app) through `@myriaddreamin/typst-ts-node-compiler`, the template is `src/lib/server/pdf/cookbook.typ`. The recipes go in as JSON and are never inserted into the markup. The font is Roboto Serif (`src/lib/server/pdf/fonts`, SIL Open Font License).

- Only people who are signed in can create a PDF, the link on the cookbook page leads through the sign-in.
- A PDF has at most 75 recipes (`PDF_RECIPE_LIMIT`), larger cookbooks have to be split.
- There are two qualities: `lesen` with 150 dpi images and `druck` with 300 dpi for printing at home.
- The PDF is stored in Vercel Blob under `exports/` and reused as long as nothing in it changes (`cookbook_exports`, the key is a hash of everything the PDF shows). A new state replaces the old file, the nightly job deletes PDFs after 30 days. Creating new PDFs is limited to 10 per person and hour.
- Images are cropped to their box and converted to JPEG. An image with at least 200 dpi at the full width of the page spans it, a smaller one is printed smaller next to the title, a tiny one is left out. The PDF page and the editor point out such images.
- Since the PDF, the browser scales photos to 3000 instead of 2400 px before the upload and the server also stores a print image (`image.print`, JPEG with up to 3000 px), which counts against the storage limit. Older images only have the AVIF variants with 2400 px, which is enough for the full width.
- Only the function of the PDF route contains the native Typst binary: `src/lib/server/cookbookPdf.ts` imports the renderer on demand, the nightly job uses `src/lib/server/cookbookExports.ts` and the route is deployed as a function of its own (`split: true`). It may run 60 seconds, the most the Hobby plan of Vercel allows, 75 recipes take about 20 to 30 seconds on one CPU. Raise `LAYOUT_VERSION` after changing the layout, so that stored PDFs are replaced.

## Nightly job

`/api/cron/daily` runs every night as Vercel cron (`src/lib/server/dailyJob.ts`). It sums up the page views per recipe and day (used for "Beliebt" on the home page and the statistics of a cookbook), deletes raw page views after 30 months, empties the trash after 30 days, deletes generated PDFs after 30 days, deletes removed entries of week planners after a day, deletes accounts 7 days after their deletion was requested, resends failed mails, closes cases about deleted content and mails the admins a summary of new reports and warnings about many mails or a full database. On Mondays it mails a report of the last week to the address of the site: new accounts and recipes, page views, visitors and the top pages, compared to the week before.

## Tracking

Visitors are counted without cookies, like [Plausible](https://plausible.io/data-policy) does it (`src/lib/server/tracking.ts`). The layout sends a beacon to `/api/event` on every navigation, because the cached ISR pages never reach the server. The server stores a hash of a random daily salt, the host, the IP and the user agent, but never the IP itself. The salt is deleted the next day, then the hashes can no longer be linked to anybody, so visitors are only unique within a day. Besides the page, only the browser and OS family without versions are stored. Bots are not counted. The numbers are shown at `/admin/stats`.

## Backups

Every night `.github/workflows/backup.yml` dumps the database with a read-only role, refuses a dump smaller than half of the last one, restores it into a temporary Postgres as a test, encrypts it with [age](https://age-encryption.org) and uploads it to Scaleway Object Storage with a key that may only write. On the first of a month the dump is also stored as a monthly backup. On Sundays the images of Vercel Blob follow (without the generated PDFs), the first Sunday of a month also as a monthly backup. Lifecycle rules of the bucket delete daily dumps and weekly images after 30 days, monthly backups of both after 360 days.

### Restore

You need the private age key from the password manager as `key.txt`. Download the backups in the Scaleway console, the key in GitHub may only write.

Database:

1. `age --decrypt --identity key.txt --output database.dump <day>.dump.age`
2. Create a branch of production in the Neon console, never restore into production directly.
3. `pg_restore --no-owner --no-privileges --clean --if-exists -n public -n drizzle --dbname=<direct url of the branch> database.dump` (`-n` skips Neon's own `neon_auth` schema).
4. Delete the accounts that were deleted after the backup: `POSTGRES_URL=<url of the branch> yarn db:reapply-deletions`.
5. Check the branch with a preview deployment, then make it the main branch or copy single rows back.

Images:

1. `age --decrypt --identity key.txt --output images.tar.gz <day>.tar.gz.age && tar -xzf images.tar.gz`
2. `BLOB_READ_WRITE_TOKEN=<token of the store> yarn restore:images images --dry-run`, then without `--dry-run`. Files already in the store are skipped, `--overwrite` uploads all.
3. Only for a new store: image URLs contain the store, so also run it with `--rewrite-urls` and `POSTGRES_URL=<database>`, then redeploy.

Delete `key.txt` and the decrypted files afterwards.

## Environment variables

They are declared in `src/env.ts` and read from `$app/env/private`. All of them are optional locally, the app explains what is missing where it is needed.

| Name                    | Description                                                    |
| ----------------------- | -------------------------------------------------------------- |
| `POSTGRES_URL`          | Postgres connection string (set by the Neon integration)       |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob token (set by the Blob integration), empty locally |
| `BETTER_AUTH_SECRET`    | Random string, signs sessions, captchas and mail links         |
| `SCW_SECRET_KEY`        | Scaleway API key for Transactional Email, empty locally        |
| `SCW_PROJECT_ID`        | Scaleway project of Transactional Email                        |
| `MAIL_FROM`             | Sender, e.g. `Kochbuchbande <hallo@mail.kochbuchbande.de>`     |
| `MAIL_REPLY_TO`         | Reply-To address, e.g. `support@kochbuchbande.de`              |
| `MAIL_WEBHOOK_SECRET`   | Secret in the URL of the Scaleway webhook for bounces          |
| `ISR_BYPASS_TOKEN`      | Random string with at least 32 characters for the revalidation |
| `CRON_SECRET`           | Random string for the crons, also a GitHub secret              |
| `BUGSINK_DSN`           | DSN of the Bugsink project, errors are only logged without it  |

The backup workflow uses the GitHub secrets `BACKUP_DATABASE_URL`, `SCW_BACKUP_ACCESS_KEY`, `SCW_BACKUP_SECRET_KEY` and `BLOB_READ_WRITE_TOKEN` and the variables `BACKUP_BUCKET`, `AGE_PUBLIC_KEY` and optionally `PG_MAJOR`.
