# Inspiration Canvas

<!-- project-family:start -->
> **Project family:** [Web & Creative Apps](https://github.com/alvarovillalbaa#web-and-creative-apps) · **Area:** Design
<!-- project-family:end -->

**Turn three references into one direction.** Compare the original board with a set of notes and a short art direction brief.

[Interactive example](docs/launch/index.html) · [Watch 30 seconds](docs/launch/demo.mp4) · [Five workflows](docs/launch/use-cases.md) · [Contribute](CONTRIBUTING.md) · [License](LICENSE)

[![Inspiration Canvas offline example showing campaign palette](docs/launch/preview.png)](docs/launch/demo.mp4)

### Try the example

Download [index.html](docs/launch/index.html) with **Download raw file** and open it locally. Select **Campaign palette**, then set **Board view** to **Annotations**. Use a separate note to give each color a purpose. Save the example as JSON to inspect the inputs and result. The film shows this standalone example. No login, installation or API key is required.

Illustrated with original shapes and written notes. This exercise runs without media uploads, workspace storage or AI generation.

### Get started

Install from a checkout with Corepack and the repository’s pinned pnpm version. Start with `corepack pnpm dev` for the device library. See the local setup below for optional databases and providers.

```sh
corepack pnpm install --frozen-lockfile
```

## Project reference

`inspiration-canvas` is a local-first, Vercel-native inspiration canvas for visual references. Upload images and videos, arrange them on an infinite canvas, annotate them, ask AI for a cohesive taste/design direction, and generate child media from selected parents.

The first screen is the product canvas. There is no landing page.

Media stay visually clear along their bottom edge. Names remain in the existing
Info and inline-comment surfaces, and each media item's accessible name identifies
it. Processing state is available in its accessible description and the Info panel;
skipped analysis is labelled separately from failure.

Media Info provides searchable category/subcategory comboboxes and removable
tag chips. Choose an existing value or select the “Create” option for a new one.
Unselected search text is not metadata. “Save info” applies the draft; a failed
save keeps it available for retry. Existing comma-containing tags remain single
tags. The [metadata browser receipt](docs/results/2026/11-05/metadata-checks.md)
records all eight cases passing once against
`d817a5b99503748b1cbfc0aaaf624962f180a58c`: six desktop and two touch-emulated
Chromium cases, with no retries, skips, flaky outcomes or global errors.
Source guards and owned cleanup passed. This checks anonymous browser storage
with authored images and disabled providers; signed-in/hosted persistence, real
providers, physical touch and full product completion remain unverified. The
[scope and earlier failures](docs/proposals/metadata-checks-v2.md),
[original source/build receipt](docs/results/2026/10-29/metadata-controls.md)
and four completed crop cases remain separate evidence.

## Product direction

New anonymous canvases save on this device without registration. Choose **On this
device** to create a named workspace, switch between canvases or copy a previous
temporary canvas. Bookmark `?canvas=<id>` to reopen a specific canvas in this
browser. Opening the root resumes the last selection. Originals, layout, crops,
metadata and comments live together in IndexedDB. A separate random token per
canvas lives in localStorage. A bookmark alone cannot open files on another
device. Clearing site data or losing the browser profile can lose access.

The [accountless canvas notes](docs/proposals/accountless-canvases.md) distinguish
this browser implementation from future shared PostgreSQL storage. Server AI
tools stay off in device mode. Use `?mode=previous` for the previous temporary,
loopback PostgreSQL or signed-in workspace. Existing data remain in their
original stores. The browser library does not automatically transfer them.

## Stack

- Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Geist
- IndexedDB for persistent browser canvases, plus the older four-hour recovery store
- Standard PostgreSQL for optional single-user local persistence
- Supabase Auth/Postgres/Storage for hosted persistence
- Optional Vercel Blob media storage for signed-in hosted uploads
- Vercel AI SDK through AI Gateway
- Vercel Workflow SDK for local ingestion and local child generation
- Vercel Eve for the Curator Agent and approval-gated tools
- Vitest and Playwright

## Local Setup

```bash
corepack pnpm install
cp .env.example .env
createdb inspiration_canvas
# Set LOCAL_PERSISTENCE_ENABLED=true in .env, then:
corepack pnpm db:push
corepack pnpm db:seed
corepack pnpm dev
```

Open `http://127.0.0.1:3000`. Local commands bind to loopback by default.

The root opens the device library without requesting the previous canvas API.
Open `http://127.0.0.1:3000/?mode=previous` to use an existing local PostgreSQL
or signed-in workspace. With local persistence enabled, the UI identifies the
PostgreSQL workspace as “Local PostgreSQL”.
Existing temporary media keep their deadline until you save a copy. Without AI credentials, upload, comments, preview,
drag, resize, crop, delete and zoom remain available. See
[local setup and data boundaries](docs/local-development.md).

The [local persistence receipt](docs/results/2026/11-06/postgres-checks.md)
records 55 focused unit cases, 16 real PostgreSQL cases and two actual
desktop/narrow browser journeys. These are separate checked sources and do not
establish hosted Supabase or complete AI/Eve acceptance.

Saving a temporary canvas to an account copies its layout, crop, metadata and
comments as well as its files. Interrupted saves can be retried without creating
another copy of the same item or comment. The browser recovery copy remains until
its original four-hour expiry; a failed or incomplete save keeps it pending.
See the [transfer contract and verification limits](docs/temporary-canvas-transfer.md).

The crop editor previews the original image with a movable selection and eight resize handles. Drag with a mouse or touch, or focus a handle and use arrow keys (Shift for larger steps). Reset restores the full image; Cancel discards the current selection. Save keeps the existing normalized crop metadata and original file. Failed saves keep the dialog and selection available for retry. See [the crop release evidence](docs/results/2026/10-27/visual-crop.md) for checks and outstanding browser acceptance.

## Vercel Setup

1. Create/link a Vercel project.
2. Create a Supabase project and run `supabase/migrations/20260626000000_create_inspiration_canvas_schema.sql`.
3. In Supabase Auth, add the production origin and `/auth/confirm` callback URL.
4. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_MEDIA_BUCKET=inspiration-media` in Vercel.
5. Use `STORAGE_DRIVER=supabase` for Supabase Storage, or provision Vercel Blob, set `BLOB_READ_WRITE_TOKEN`, and use `STORAGE_DRIVER=blob`.
6. Enable AI Gateway and run `vercel env pull .env.local` for OIDC, or set `AI_GATEWAY_API_KEY`.
7. Deploy normally through Vercel.

## Environment

See `.env.example` for all variables:

- `DATABASE_URL`: PostgreSQL connection string for the explicitly enabled local mode.
- `LOCAL_PERSISTENCE_ENABLED`: exact `true` enables the single-user loopback API outside Vercel. Default is off.
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Supabase Auth/Postgres credentials for hosted persistence.
- `SUPABASE_MEDIA_BUCKET`: Supabase Storage bucket, default `inspiration-media`.
- `STORAGE_DRIVER`: `local`, `supabase`, or `blob`.
- `UPLOAD_DIR`: local upload directory.
- `BLOB_READ_WRITE_TOKEN`: Vercel Blob token when `STORAGE_DRIVER=blob`.
- `ENABLE_AI`: toggles AI features.
- `AI_GATEWAY_API_KEY` / `VERCEL_OIDC_TOKEN`: AI Gateway credentials.
- `MAX_UPLOAD_MB`, `ENABLE_VIDEO_UPLOADS`, `AI_TEXT_MODEL`, `AI_IMAGE_MODEL`.

## Eve Curator Agent

The Eve agent lives under `agent/`. It exposes tools for reading canvas media, inspecting selections/comments, proposing metadata, creating taste briefs, proposing child prompts, generating child media, auto-arranging media, and finding similar/duplicate media.

All mutating Eve tools create approval records instead of writing directly.

## Workflows

The workflows under `workflows/` use the local repository. Local route handlers
fall back to direct execution if Workflow runtime endpoints are unavailable.

Signed-in Supabase child generation runs inside the authenticated request.
`POST /api/generate-child` returns 200 only after confirmed completion. When a
known run's outcome is uncertain, “Check saved result” reads the owner's saved
run; it cannot resume execution. The model calls share a 45-second/request-abort
budget with SDK retries disabled, and the route declares a 60-second maximum.
The budget does not make requests durable, stop in-flight database/storage
operations, or guarantee provider work and billing stop. Uncertain stored
results are retained. See the [coordinator contract](docs/proposals/supabase-child-generation.md).

## Commands

```bash
corepack pnpm dev
corepack pnpm build
corepack pnpm start
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm test:e2e
corepack pnpm db:push
corepack pnpm db:seed
```

## Known Limitations

- Video thumbnail/duration extraction is best-effort locally without ffmpeg.
- Generated video is documented as an extension point; v1 implements generated images.
- Provider-backed Curator and generation acceptance still requires configured credentials and separate runtime checks; the supported Eve/AI versions and release evidence are recorded in `docs/implementation-notes.md`.

The [generation follow-up](docs/results/2026/11-07/supabase-generation-attempt-2.md)
passed seven AI-helper cases, changed-test lint and the complete focused type
check. It binds 69 unchanged repository/coordinator/route cases and their lint
inputs to the [first run](docs/results/2026/11-07/supabase-generation-attempt-1.md),
whose overall fixture type failure remains recorded. These checks mock auth,
SDK and storage boundaries; they do not establish real Supabase/RLS, model,
signed-in browser or request-lifetime acceptance.

## Roadmap

- Supabase-backed AI ingestion, durable child-generation coordination, and hosted/model acceptance
- Direct Blob or Supabase client uploads for very large video files
- Vector similarity search for visual embeddings
- Generated video workflows
- Full Eve streaming UI once hosted Eve sessions are configured
