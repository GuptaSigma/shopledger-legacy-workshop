# Project guide

## Stack

- Node.js with Express 4 and `body-parser`.
- Browser UI built from static HTML, CSS, and JavaScript in `public/`; there is no frontend build step.
- JSON-file persistence in `data/db.json`, accessed through `lib/store.js`.
- Runtime dependencies listed in `package.json`: `express` and `body-parser`.

## Module map

- `server.js`: Express app setup, static file serving, API router mounting, and HTML invoice route.
- `config.js`: port, shop metadata, tax slabs, inventory defaults, and coupons.
- `routes/`: `products.js` (catalog/coupons), `orders.js` (order lifecycle), `customers.js` (khata/settlements), and `reports.js` (dashboard, GST reconciliation, pricing preview, admin export).
- `lib/`: `store.js` (JSON persistence/audit log), `inventory.js`, `pricing.js`, `tax.js`, `coupons.js`, `orders.js`, `ledger.js`, `reports.js`, `invoice.js`, and `dates.js` (business logic).
- `public/`: `index.html`, `js/app.js`, and `css/style.css` (browser UI).
- `data/db.json`: current application data and sample records.

## Commands

- `npm start` — runs `node server.js`; serves the app on port 3000 by default, or the value of `PORT`.
- `npm test` — currently a placeholder that prints “Error: no test specified” and exits with failure; no test suite is configured.

## Change rules

1. Write characterization tests before changing behaviour.
2. Change only the module the ticket is about.
3. Tests must never touch `data/db.json`.
4. Add no dependencies.
