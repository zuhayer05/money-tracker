# Money Tracker

Personal finance, monthly budget, and debt tracker backed by Supabase and hosted on Netlify (`publish = "Code"`).

## Project Structure

- `Code/` — Static web application published by Netlify
  - `index.html` — Semantic page structure
  - `manifest.json` — Web app manifest
  - `sw.js` — Service Worker for push notifications
  - `assets/` — Extracted icons and avatar/brand images
  - `css/` — Modular stylesheets (`variables.css`, `reset.css`, `layout.css`, `components.css`, `forms.css`, `dashboard.css`, `themes.css`, `responsive.css`)
  - `js/` — ES Modules (`app.js`, `auth.js`, `budget.js`, `config.js`, `currency.js`, `debts.js`, `history.js`, `i18n.js`, `import-export.js`, `notifications.js`, `profile.js`, `state.js`, `storage.js`, `supabase.js`, `theme.js`, `transactions.js`, `utils.js`)
- `netlify.toml` — Netlify build/publish configuration (`publish = "Code"`)

## Local Development & Checks

```bash
npm run check
npm run dev
```
