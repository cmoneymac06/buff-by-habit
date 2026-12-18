# buff-by-habit

```bash
npm install
npm run dev      # dev server
npm test         # vitest (engine, timer, storage)
npm run build    # production build + PWA service worker
```

See `PLAN.md` for the design, rules and roadmap. Streak/XP rules live in `src/domain/config.ts`.

## Hosting (GitHub Pages)

Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds with `BASE_PATH=/<repo>/`
and publishes to GitHub Pages. One-time setup: repository Settings → Pages → Source: **GitHub Actions**.
Then open the Pages link on a phone and use "Add to Home Screen".

Data lives in the browser (IndexedDB) on each device. Use Me → Download backup to save it.
