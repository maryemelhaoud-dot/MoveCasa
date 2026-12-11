# MoveCasa

**Stress-free moving, connected to Odoo.**

MoveCasa is a web platform for a moving company operating in Morocco. Customers pick what they are moving, enter their addresses and date, get an instant price, and follow the move step by step. Odoo acts as the back-office: every customer action creates or updates a record in Odoo, and every status change made by the team is reflected live on the website.

## Features

- **4-step customer journey:** choose rooms and large items, enter addresses and date, get an instant price (movers and truck included), track the move.
- **Transparent pricing:** itemised breakdown in Moroccan dirhams (MAD / DH).
- **Moroccan cities only:** 45 cities, validated on both the client and the server.
- **Odoo integration:** contact, CRM opportunity, quotation, sales order and invoice are created automatically.
- **Real-time tracking:** status follows the Odoo CRM pipeline; team lead and truck are shown once the crew is on its way.
- **Customer accounts (optional):** customers can order without an account, or sign up to see all their moves.
- **Demo mode:** runs without an Odoo server (Odoo is simulated in memory).
- **Automated tests:** 18 tests covering pricing, the full journey and both Odoo protocols.

## Tech stack

| Layer | Technology |
|---|---|
| Front end | React 18, Vite 5, lucide-react |
| Back end | Node.js 20+, Express 4 |
| Validation and security | Zod, Helmet, CORS, express-rate-limit, Node `crypto` (scrypt, HMAC-SHA256) |
| Back-office | Odoo 19 (CRM, Sales, Invoicing, Employees) via the JSON-2 API (JSON-RPC for Odoo 14–18) |

## Architecture

```
Browser (React)  <-- HTTPS / JSON -->  Express server  <-- JSON-2 API -->  Odoo
```

The browser never talks to Odoo directly. The server is the only component that holds the Odoo credentials.

```
client/   React app: home, item selection, addresses, quote, tracking, account
server/   Express API: pricing, Odoo integration, accounts, automated tests
```

## Getting started

Requirements: **Node.js 20 or later**.

```bash
npm run install:all     # install server and client dependencies
npm run build           # build the website
npm start               # http://localhost:4000
```

Development mode (two terminals): `npm run dev:server`, then `npm run dev:client` (http://localhost:5173).

Without an Odoo URL in the configuration, the app starts in **demo mode**. To move a request forward as an employee would in Odoo:

```bash
curl -X POST localhost:4000/api/dev/advance \
  -H "Content-Type: application/json" \
  -d '{"reference":"MC-XXXXXX"}'
```

Run the tests with `npm test`.

## Configuration

Copy `.env.example` to `.env` (project root) and fill in the values.

| Variable | Description |
|---|---|
| `ODOO_URL`, `ODOO_DB`, `ODOO_API_KEY` | Odoo address, database name and API key. Leave `ODOO_URL` empty for demo mode. |
| `ODOO_API` | `json2` (Odoo 19+, default) or `jsonrpc` (Odoo 14–18). |
| `ODOO_LOGIN` | Odoo login, required only with `jsonrpc`. |
| `ODOO_SALES` | Set to `off` to use the CRM only (no quotations, orders or invoices). |
| `ODOO_PARTNER_LANG` | Language for new customers, e.g. `fr_FR` (the language must be installed in Odoo). |
| `STAGE_QUOTED`, `STAGE_CONFIRMED`, `STAGE_EN_ROUTE`, `STAGE_LOADING`, `STAGE_DELIVERED` | Pipeline stage names, if different from the defaults. |
| `PORT`, `CORS_ORIGIN`, `AUTH_SECRET` | Server port (default `4000`), allowed origin and session secret. |

## Odoo setup

1. Install the **CRM**, **Sales**, **Invoicing** and **Employees** apps.
2. In CRM > Configuration > Stages, create five stages in this order: **Devis envoyé → Confirmé → Équipe en route → Chargement → Livré**.
3. Create an API key: *My Profile > Account Security > New API Key*.
4. For each team lead, create an Odoo user with Sales access and add a phone number to the user's contact.
5. Create one CRM tag per truck, e.g. `Camion 20 m³ - 12345-A-6`.
6. Start the server and open `http://localhost:4000/api/odoo/status`. It should report `"mode": "odoo"`, `"ok": true` and `"sales": {"ok": true}`.

On Odoo Online, access to the external API depends on the plan.

## What is created in Odoo

| Customer action | Result in Odoo |
|---|---|
| Sign up or request a quote | Contact (`res.partner`), created without duplicates. |
| Request a quote | CRM opportunity (`crm.lead`) named `[MC-XXXXXX] Departure → Arrival`, plus a quotation (`sale.order`) with one line per price component. |
| Confirm the move | Opportunity moves to **Confirmé**; the quotation is confirmed and becomes a sales order. |
| Team assigns the crew | **Salesperson** = team lead, **Tags** = truck. |
| Team moves the card | Status updates on the tracking page. |
| Card reaches **Livré** | The invoice is created and posted. |

A background job runs every minute and reconciles orders with the CRM pipeline, so a card moved directly in Odoo still triggers the order confirmation and the invoice, exactly once.

If the Sales app is unavailable, the request is still saved in the CRM and the error is logged.

## Pricing

All amounts are in dirhams. The rules live at the top of `server/src/pricing.js`.

| Component | Value |
|---|---|
| Base fee | 300 DH |
| Per mover | 150 DH (2 movers up to 10 m³, 3 up to 25 m³, 4 above) |
| Per kilometre | 3 DH |
| Per cubic metre | 80 DH |
| Per floor without elevator | 60 DH (departure and arrival) |
| Rounding / minimum | Rounded to 50 DH, minimum 800 DH |

The truck is the smallest of 12, 20, 30 and 45 m³ that fits the volume with a 10 % margin. Distance is estimated from the great-circle distance between city centres multiplied by 1.2, or 15 km within the same city. Prices are estimates and should be confirmed by the team.

## Security

- The Odoo API key stays on the server and is never sent to the browser.
- All inputs are validated with Zod; request bodies are limited to 50 kB.
- API rate limiting (60 requests/minute) and stricter limits on sign-in and sign-up.
- Passwords are hashed with scrypt; sessions use signed HMAC-SHA256 tokens.
- Tracking requires both the reference and the customer's e-mail, and returns identical errors for unknown references and wrong e-mails.

## API

| Route | Purpose |
|---|---|
| `GET /api/health` | Server status and mode. |
| `GET /api/odoo/status` | Odoo connection, pipeline stages, Sales availability. |
| `GET /api/catalog` | Rooms, large items and cities. |
| `POST /api/requests` | Create a request (contact, opportunity, quotation). |
| `POST /api/requests/confirm` | Confirm a move. |
| `POST /api/tracking` | Stage, date, price and crew (reference + e-mail). |
| `POST /api/auth/register`, `POST /api/auth/login` | Sign up and sign in. |
| `GET /api/auth/me`, `GET /api/my-requests` | Profile and moves of the signed-in customer. |
| `POST /api/dev/advance` | Demo mode only: simulates progress by the team. |

## Customisation

- **Prices:** constants at the top of `server/src/pricing.js`.
- **Rooms and items:** `server/src/catalog.js` and `client/src/data.js` (same identifiers).
- **Cities:** `server/src/catalog.js` and `client/src/data.js` (same list).
- **Images:** `client/public/img/` and `client/public/img/items/`.

## Known limitations and roadmap

- Distance by road using a routing service instead of the current estimate.
- E-mail or SMS notifications at each stage.
- Online payment, with automatic payment recording in Odoo.
- E-mail verification at sign-up.
- Fleet and Planning modules for advanced crew and truck scheduling.
- Public hosting with HTTPS.
