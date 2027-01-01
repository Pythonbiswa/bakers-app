# Bakers App

A private, on-device app for home bakers. Each baker sets their own name, logo and colour: orders, payments in and out, invoices,
expenses, a calendar with a daily cake limit, customer photos and instructions, before/after slides, reviews, reminders,
customer suggestions, a new-cakes flyer maker, trends, a dashboard and a help video for each feature.

- **Past orders:** load an Excel or CSV file in Tools > Past orders. Order numbers look like 2026-DEC-0001.
- **Phone app:** `index.html` (installs from Chrome as a web app).
- **Laptop dashboard:** `dashboard.html` (read-only; opens a backup file made by the phone app).
- All data stays on the device. There is no server and no account.
- Strict content security policy, no third-party code. Run `node security-check.js` to verify.
