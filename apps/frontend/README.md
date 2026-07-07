# @api-to-ui/frontend

`main-service`'s own control-plane UI: Google OAuth (directly against
Supabase Auth, same as `apps/agent-backend-template`/`apps/frontend-template`
never touching the OAuth flow itself), project management, and
triggering/downloading the two generated zips. Deliberately minimal — a
single authenticated page, no routing library, no design system beyond a
couple of shadcn-style primitives.

## Stack

Vite + React + TypeScript + Tailwind CSS v4, built as a static site
(hostable on GitHub Pages, same pattern as `apps/frontend-template`).

## Architecture

- **Auth** ([`src/lib/supabaseClient.ts`](src/lib/supabaseClient.ts),
  [`src/hooks/useSession.ts`](src/hooks/useSession.ts)): this app performs
  `supabase.auth.signInWithOAuth({ provider: 'google' })` directly against
  Supabase Auth using only the anon key, then sends the resulting session's
  access token to `main-service` as `Authorization: Bearer <jwt>`. It never
  holds a service-role key.
- **API client** ([`src/lib/apiClient.ts`](src/lib/apiClient.ts)): a thin
  `fetch` wrapper parameterized by a `getAccessToken()` getter (so it always
  reads the latest token rather than one captured at construction time) and
  a `fetchImpl` (so tests can inject a fake). Exposes `getJson`, `postJson`,
  and `postForBlob` (for the two zip-download endpoints, which return
  `application/zip` rather than JSON).
- **Projects** ([`src/hooks/useProjects.ts`](src/hooks/useProjects.ts)):
  loads/refreshes `GET /projects`. [`NewProjectForm`](src/components/NewProjectForm.tsx)
  posts to `POST /projects`; [`ProjectCard`](src/components/ProjectCard.tsx)
  shows each project's status and two "Download agent backend"/"Download
  frontend" buttons wired to `POST /projects/:id/generate/agent-backend` and
  `POST /projects/:id/generate/frontend`. Downloads are saved via
  [`triggerBlobDownload`](src/lib/download.ts) (an invisible, temporary
  anchor click) — no server-side persistence of the generated zip.
- **Pages**: [`LoginPage`](src/components/LoginPage.tsx) (signed out) and
  [`ProjectsPage`](src/components/ProjectsPage.tsx) (signed in) — composed
  directly in [`App.tsx`](src/App.tsx) based on `useSession`'s state; no
  router, since there's currently only one authenticated view.

## Configuration

Copy `.env.example` to `.env` and fill in:

- `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` — same Supabase project as
  `apps/main-service`.
- `VITE_MAIN_SERVICE_URL` — the `apps/main-service` deployment this UI talks to.
- `VITE_BASE_PATH` — only needed for a GitHub Pages *project* page.

## Development

```bash
npm install
cp apps/frontend/.env.example apps/frontend/.env
npm run test --workspace @api-to-ui/frontend
npm run dev --workspace @api-to-ui/frontend
npm run build --workspace @api-to-ui/frontend  # outputs apps/frontend/dist, deployable to GitHub Pages
```
