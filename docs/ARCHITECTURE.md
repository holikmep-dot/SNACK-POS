# SNACK POS: architecture

## Layers (dependencies point downward)
ui/ -> services/ (added per phase) -> domain/ (pure rules, no DOM or DB) and db/

## Folders
    index.html  manifest.webmanifest  sw.js
    css/  js/{app.js,db/,domain/,ui/}  vendor/  icons/  tests/  docs/
Later: js/services/{sales,inventory,barcode,report,backup}.js

## Database (Dexie, version 1)
`++id` keys; `&` unique; `*Id` fields are logical references checked in services (IndexedDB has no foreign keys). Indexes are in js/db/db.js.
counters is an extra table for transaction numbers.

## Rules fixed before UI work
1. Money is whole rupiah; stock is a whole number of base units.
2. Stock = sum of batch quantities. Every change writes a stock_movements row in the same DB transaction.
3. Checkout writes sale, items, payment, batches, movements, counter and audit log in ONE transaction. Unique requestId blocks double submits.
4. FEFO: earliest expiry first, no-expiry last, expired never sold. Negative stock is off.
5. Each sale stores the actual batch cost (COGS), so later price edits don't change past profit.
6. Gross sales = before discounts. Net sales = gross - discounts - returns. Tax is not revenue. Gross profit = net sales - COGS (+ cost of goods restocked by returns). Net profit = gross profit - expenses.
7. Partial and unpaid sales count as revenue; the unpaid part is a receivable, not cash.
8. Finalized sales are cancelled or returned, never deleted.

## Wireframe (portrait)
    | Snack POS        [theme] |
    | Today's sales (large)    |
    | Month      | Transactions|
    | Profit     | Receivables |
    | Products   | Stock value |
    | Stock alerts list        |
    [Home Products Sales Stock Reports Settings]

## Phases
1 Foundation (this build) · 2 Products, barcode · 3 POS · 4 Inventory · 5 Finance, returns · 6 Charts, reports, export · 7 Backup, PIN, final QA
