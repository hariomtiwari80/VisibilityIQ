# VisibilityIQ

VisibilityIQ is an academic MVP for managing websites and producing saved SEO audit reports. It checks page metadata, headings, images, links, social metadata, mobile viewport settings, and robots.txt/sitemap resources. Its score is a transparent **VisibilityIQ audit score**, not a search ranking or prediction. The heuristic gives a passed check 1 point, a warning 0.5 points, a failed check 0 points, excludes not-applicable checks, and rounds the percentage to the nearest integer.

## What is implemented

- Email/password registration and login using the existing JWT, refresh-cookie, bcrypt, and email-verification flow.
- Authenticated website management and owner-scoped audit history.
- One-page HTML fetching and parsing, with per-module structured findings and partial-failure reporting.
- SEO checks for metadata, heading structure, images, links, social tags, mobile compatibility, and robots/sitemaps.
- Saved audit reports in MongoDB.
- A small responsive, same-origin browser interface served by Express.

## Stack and structure

- Node.js, Express 5, Mongoose/MongoDB
- Zod request validation, bcrypt password hashing, JWT access tokens and HTTP-only refresh cookies
- Cheerio HTML/XML parsing
- Plain HTML, CSS, and browser JavaScript served from `server/public` (no separate frontend build)

```text
server/
  public/                 Browser UI
  scripts/                Focused tests
  src/
    controllers/          Authentication, website, and audit handlers
    models/               User, website, and audit schemas
    routes/               API route modules
    services/seo/         Audit analyzers and orchestration
    utils/                Authentication and URL validation helpers
```

## Setup

Requirements: Node.js 20 or newer, npm, and a reachable MongoDB instance.

1. Copy `server/.env.example` to `server/.env` and set the values. From PowerShell at the repository root:

   ```powershell
   Copy-Item server\.env.example server\.env
   ```

2. Set `MONGO_URI`, independent random `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values, and working SMTP credentials. SMTP is required because new accounts must verify their email before logging in. Google OAuth variables are optional.
3. Install and start the backend:

   ```powershell
   cd server
   npm ci
   npm run dev
   ```

4. Open <http://localhost:5000>, register, follow the verification email, log in, add a website, and run an audit.

For production, set `NODE_ENV=production` and serve the app over HTTPS so the refresh cookie is marked secure.

## API

Authentication routes are available under `/api/auth` (legacy `/auth` routes remain available):

```text
POST /api/auth/register
POST /api/auth/login
POST /api/auth/logout
POST /api/auth/refresh

GET  /api/websites
POST /api/websites
GET  /api/websites/:websiteId
GET  /api/websites/:websiteId/audits
POST /api/websites/:websiteId/audit
GET  /api/audits/:auditId
```

Website and audit routes require a bearer access token. Website and audit queries are scoped to the authenticated owner. Website URLs are normalized to HTTP or HTTPS; the fetchers additionally reject private/local addresses and validate redirect destinations. Audit execution is synchronous, limited to five requests per user per minute, and prevents overlapping audits of the same website in one server process.

## Tests

From `server/`, run:

```powershell
npm test
```

The deterministic suite covers the API/static-page smoke path, website URL validation, each SEO analyzer, safe bounded sitemap traversal, and audit orchestration. `npm test` does not run `scripts/test-page-fetcher.js`, since that script deliberately accesses a live public website.

## Limitations

- HTML analysis does not execute page JavaScript or render a browser.
- Robots/sitemap checks are bounded to same-host HTTP(S) resources, 2 MB per response, a 10-second request timeout, at most 10 sitemap resources, and depth 2. Cross-origin sitemap resources are reported as not checked.
- The in-memory audit concurrency/rate limit resets when the server restarts and is not shared across multiple server instances.
- A MongoDB service and SMTP account must be configured manually. Database-backed register/login and ownership flows require those services; the automated smoke tests do not claim to verify a live MongoDB workflow.
- The report is a technical checklist, not proof of indexing, traffic, Core Web Vitals, rankings, or Google performance.
