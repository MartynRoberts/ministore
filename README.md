# MiniStore

MiniStore is a full-stack ecommerce demonstration built to show how I approach
production-style frontend architecture, server-side business rules, data
normalization, persistence, accessibility, and automated testing.

The storefront uses DummyJSON as its supplier feed, but the application owns a
stable product contract and all transactional state. Browsing can fall back to a
local product snapshot, while checkout always validates current supplier data,
server-calculated prices, and shared inventory before creating an order.

> This is a portfolio project. Payments, fulfilment, emails, and customer
> accounts are simulated; no money is charged and no goods are shipped.

## What the application demonstrates

- A responsive storefront with a sticky header, fixed hero treatment, category
  discovery, product recommendations, favourites, and a persistent basket.
- Server-driven catalogue search with debounced suggestions, category facets,
  sorting, pagination, bookmarkable URLs, and cancellation of stale requests.
- A provider adapter that validates and normalizes DummyJSON payloads before
  they reach the UI.
- Rich product pages with image galleries, ratings and reviews, availability,
  delivery, returns, warranty, dimensions, and product identifiers.
- Tag- and brand-aware catalogue search, with related products ranked by shared
  tags, category, brand, availability, and rating.
- Server-authoritative basket pricing, delivery calculations, product variants,
  inventory checks, and quantity limits.
- Transactional stock reservations with expiry, protection against overselling,
  and exactly-once stock release or commitment during order transitions.
- A simulated checkout with validated UK delivery details, approved, declined,
  and pending payment outcomes, immutable order snapshots, and idempotent retry
  handling.
- Session-scoped order history and cancellation controls.
- A protected admin workspace for order lifecycle management and editable stock
  scenarios, including sold-out and low-stock demonstrations.
- A reusable design system based on semantic CSS theme variables and shared
  React primitives for buttons, fields, cards, status messages, loading states,
  and layouts.
- Automated domain, persistence, API, security, and component tests.

## Technology

| Area | Implementation |
| --- | --- |
| Framework | Next.js 16 App Router and React 19 |
| Language | TypeScript, with a small amount of legacy JavaScript |
| Styling | Tailwind CSS 4 and semantic CSS custom properties |
| Persistence | Neon Postgres in production, with Node SQLite for local development and tests |
| Product feed | Normalized DummyJSON with a local fallback |
| Mutations | Next.js Server Actions |
| Component tests | Jest, JSDOM, and React Testing Library |
| Domain tests | Node's built-in test runner |
| Deployment | Vercel through GitHub Actions |

## Customer experience

The homepage introduces the store through a responsive hero, category cards,
and a horizontally scrollable Top Sellers collection. All product cards share
the same hover and keyboard-focus treatment and expose direct basket and
favourite actions.

The catalogue is rendered from normalized server data. Search terms, category,
sort order, favourites-only mode, and page number are stored in the URL. This
makes result pages shareable and keeps filtering compatible with browser
navigation. The header suggestion endpoint returns up to four lightweight
matches after a 300 ms debounce; short searches do not issue a request.

Product pages display the normalized product record and related products.
Clothing categories expose MiniStore-owned S, M, L, and XL variants; other
products use a Standard variant. Each variant is stored as an independent basket
line.

Basket data, favourites, and delivery preference persist in Postgres behind an
opaque 30-day HTTP-only session cookie. The server recalculates every quote from
the current catalogue. Monetary values are stored as integer pence, with GBP as
the display currency. Standard delivery is £3.50 and becomes free at £100;
premium is £4.50 and next-day is £5.00.

Continuing from the basket reserves shared stock for 15 minutes and opens the
checkout directly. The final submission
revalidates the session, basket fingerprint, current price, inventory, delivery
details, and simulated payment outcome. A unique checkout identifier makes
retries idempotent. Orders are visible only to the session that created them.

## Admin demonstration

`/admin` redirects to `/admin/orders`. After signing in, a reviewer can:

- inspect the 200 most recent demo orders;
- move orders through valid lifecycle transitions;
- review status history;
- edit shared on-hand inventory;
- create sold-out and low-stock scenarios; and
- observe how active reservations constrain stock changes.

Order transitions are explicit:

```text
pending → paid → processing → shipped
    └──────────────→ cancelled
```

The admin password is configured through `MINISTORE_ADMIN_PASSWORD`. For the
portfolio demo it can intentionally be set to `password`. Login attempts are
rate-limited in memory, password comparison uses constant-time comparison, and
the signed admin cookie is HTTP-only, SameSite Strict, secure in production, and
expires after eight hours.

## Architecture

```mermaid
flowchart LR
    Browser[Next.js UI] --> Pages[Server Components]
    Browser --> Actions[Server Actions]
    Browser --> Routes[Catalogue API routes]
    Pages --> Catalogue[Catalogue service]
    Routes --> Catalogue
    Catalogue --> Adapter[DummyJSON adapter]
    Adapter --> DummyJSON[(DummyJSON)]
    Adapter --> Snapshot[(Local snapshot)]
    Actions --> Store[Shop store]
    Actions --> Checkout[Checkout rules]
    Checkout --> Supplier[Uncached supplier validation]
    Store --> SQLite[(Local SQLite)]
    Store --> Neon[(Neon Postgres)]
```

### Project structure

```text
.github/                       Deployment workflow
.storybook/                    Story discovery, preview and Storybook mocks
public/                        Static assets
src/
  app/
    _components/               Storefront shell
    admin/orders/              Admin route
    api/products/suggestions/ Catalogue API and suggestions
    basket/ checkout/          Purchase journey routes
    favourites/ orders/[id]/  Session-scoped customer routes
    products/[slug]/           Catalogue and product details
  components/
    ui/                        Design system and loading primitives
  data/                        Offline catalogue snapshot
  features/
    admin/                     Actions, controls and authentication
    basket/                    Basket management, drawer and quote rules
    checkout/                  Form, actions, fresh supplier feed and discounts
    favourites/                Favourite controls, saved products and feedback
    orders/                    Order actions, summaries and status rules
    products/                  Discovery, search, product UI and recommendations
    shop/                      Session actions and shared shop provider
  hooks/                       Shared React hooks
  lib/
    database/                  SQLite and Neon Postgres stores
  types/                       Shared product contracts
  utils/                       Shared money formatting
tests/                         Node server and integration tests
```

### Ownership and imports

- `src/app` owns URLs, metadata, loading and error boundaries, and composition.
  The root layout mounts the shop provider and basket drawer. The basket route
  combines product cards and shop state for its empty-basket recommendations.
- Features own business-specific components, rules and actions. Tests, stories
  and styles sit beside the components they cover. As an example,
  `src/features/products/components/ProductCard.tsx` belongs to products even
  when another route uses it.
- Use `@/` for imports across source areas and relative imports for nearby
  files. Keep dependencies flowing from routes to features and from shared
  consumers to their underlying utilities. ESLint prevents feature and shared
  code from importing routes, and keeps shared components, hooks, libraries,
  types and utilities independent of features.
- Features can use a specific component, action or utility from another feature
  where the behaviour is shared. Checkout uses basket quotes and order
  summaries, and products and favourites use the shop provider. Keep these
  imports direct and avoid cycles between modules.
- Shop keeps basket and favourites mutations together because both use the same
  session cookie, persisted state and mutation sequencing. The database stores
  are the narrow shared-library exception. They use basket and checkout
  contracts and order transition rules to keep each operation transactional.
  Customer cancellation and authorised admin updates share one order transition
  path. Admin sign-in and stock controls own their actions under `admin`.
- `src/lib/api.ts` owns cached supplier requests and catalogue fallback.
  `src/lib/products.ts` normalises the supplier payloads for both browsing and
  checkout, while `src/types` defines the application-owned product contract.
  Database modules, admin authentication, and the fresh checkout feed and
  rules are marked server-only. Client components can call Server Actions
  through their exported action functions.
- Design tokens live in `src/app/globals.css`. Tailwind discovers classes in
  the colocated components and stories. Money formatting uses a single module
  in `src/utils` with separate functions for supplier prices and integer-pence
  basket totals.

### Adding a feature

Start with the nearest existing feature. Add components, hooks or actions
there as needed and colocate their tests and stories. For a new URL, add the
Next.js route under `src/app` and compose the feature from that route. Put
cross-feature server scenarios in `tests`. Promote code to a shared directory
when it has a reusable, feature-independent responsibility.

## Routes and APIs

| Route | Purpose |
| --- | --- |
| `/` | Homepage, categories, and Top Sellers |
| `/products` | Searchable and filterable catalogue |
| `/products/[id]` | Product details, variants, and recommendations |
| `/favourites` | Products saved by the current session |
| `/basket` | Basket editing, delivery selection, and totals |
| `/checkout` | Validated delivery form, order summary, and simulated payment submission |
| `/orders` | Current session's order history |
| `/orders/[id]` | Order details and valid customer controls |
| `/admin/orders` | Protected order and inventory management |

`GET /api/products` accepts `q` or `search`, `category`, `sort`, `page`,
`pageSize`, and `favs=true`. It returns normalized items, total counts, safe page
metadata, and category facets. Responses are private and not shared by caches.

`GET /api/products/suggestions?q=...` returns at most four normalized summaries.
Queries shorter than two characters return an empty result. Successful responses
may be cached publicly for 60 seconds.

## Local development

Requirements:

- Node.js 24 or newer
- npm

Clone the repository and install dependencies:

```bash
git clone https://github.com/MartynRoberts/ministore.git
cd ministore
npm ci
```

Create `.env.local`:

```dotenv
MINISTORE_ADMIN_PASSWORD=password
# Use Neon Postgres when set. Prefer Neon's pooled connection string.
DATABASE_URL=postgresql://user:password@host/database?sslmode=require
# Optional SQLite fallback when DATABASE_URL is omitted
MINISTORE_DB_PATH=.data/ministore.sqlite
# Optional locally; set to the public origin for canonical and sitemap URLs
NEXT_PUBLIC_SITE_URL=https://example.com
# Umami website ID; analytics remains disabled when omitted
NEXT_PUBLIC_UMAMI_WEBSITE_ID=00000000-0000-0000-0000-000000000000
# Optional for self-hosted Umami; defaults to Umami Cloud
NEXT_PUBLIC_UMAMI_SCRIPT_URL=https://cloud.umami.is/script.js
```

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Database tables are created
lazily. Omit `DATABASE_URL` to use the local SQLite fallback.

## Neon production database

Create a Neon project and copy its pooled connection string. In Vercel, add it
as a sensitive `DATABASE_URL` environment variable for Production (and Preview
if desired), then redeploy. The application creates its tables and indexes on
the first database-backed request; no separate migration command is required.

Do not configure `MINISTORE_DB_PATH` on Vercel. The deployed application
filesystem is read-only and `/tmp` storage is ephemeral, while Neon provides
persistent state shared by all serverless instances.

## Testing and quality checks

MiniStore has two complementary test layers:

- **42 Node tests** cover API normalisation and failure handling, catalogue
  queries, server actions, basket rules, SQLite persistence, checkout security,
  competing stock reservations, order transitions, and admin authorization.
- **31 Jest and React Testing Library tests** cover shared UI primitives,
  accessible form behaviour, pagination, product-card interactions, and the
  admin password experience.

Run the complete suite and generate frontend coverage:

```bash
npm run test:ci
```

Additional commands:

| Command | Purpose |
| --- | --- |
| `npm test` | Run component tests once |
| `npm run test:watch` | Run relevant component tests while developing |
| `npm run test:coverage` | Generate terminal and HTML Jest coverage |
| `npm run test:server` | Run the domain and server suite |
| `npm run lint` | Run ESLint |
| `npx tsc --noEmit` | Type-check source and tests |
| `npm run build` | Create and validate the production build |
| `npm run build-storybook` | Build the component stories |
| `npm run test:storybook` | Run Storybook interaction tests in headless Chromium |

Component tests query accessible roles, labels, and visible text and use
`user-event` for interaction. Domain tests exercise authoritative rules and real
SQLite transactions. Jest coverage measures the configured frontend source;
the separate Node suite is not included in the Jest percentage.

## Data, resilience, and security decisions

- Browsing uses a cached DummyJSON feed with one-hour revalidation. Network,
  HTTP, JSON, and schema failures fall back to `src/data/products.json`.
- Checkout deliberately bypasses that fallback and fetches uncached supplier
  data. An order cannot be approved when current price and stock cannot be
  verified.
- All mutation inputs are validated on the server. Product IDs, variants,
  quantities, delivery methods, checkout ownership, and order transitions are
  treated as untrusted.
- Basket and order cookies contain opaque identifiers or signed tokens rather
  than customer or commerce data.
- SQLite transactions coordinate inventory across connections and roll back
  failed order operations without losing reservations or basket contents.
- Product images remain remote DummyJSON assets and therefore require network
  access even when catalogue text uses the local snapshot.

## Accessibility

Mini Store targets WCAG 2.2 Level AA. The shared design system provides visible
keyboard focus, labelled controls, accessible loading and error announcements,
minimum control sizes, semantic page landmarks, a skip link, responsive reflow,
and reduced-motion behaviour. Mobile navigation moves focus as users enter and
leave menu levels, and Escape closes open navigation and restores trigger focus.

Representative homepage, catalogue, product, basket, favourites, checkout,
orders, and admin routes score 100 in Lighthouse accessibility audits. Automated
results do not establish WCAG conformance on their own; releases should also be
checked with keyboard-only navigation, browser zoom and a representative screen
reader on supported browsers.

## Deployment

Pull requests run lint, type checks, server tests, Jest tests, Storybook
interaction tests in Chromium, and a production build. Pushes to `main` rerun
the same checks and use the Vercel build before production deployment.

Pushes to `main` trigger `.github/workflows/deploy.yml`, which builds and deploys
the project to Vercel. The workflow requires these GitHub repository secrets:

- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

The production environment must also define `MINISTORE_ADMIN_PASSWORD` and
should define `NEXT_PUBLIC_SITE_URL` as its public origin. Vercel deployment
URLs are detected automatically when the latter is omitted. The
default SQLite store is appropriate for this single-instance demonstration. A
multi-instance or serverless production commerce system would use a shared
managed database, durable job processing, account-based identity, a real payment
provider with verified webhooks, and integrations for fulfilment and customer
communications.

## Scope

MiniStore is intentionally a focused commerce simulator. It demonstrates the
application boundaries and failure handling expected in a larger ecommerce
platform without pretending that a portfolio deployment provides live payment,
warehouse, identity, tax, or fulfilment services.
