# Jellykit (Opensource edition)

551 free tools to edit photos, compress images, merge and sign PDFs, clean up data, format code and convert files. No sign-up, no install.

**Original site:** [jellykit.site](https://jellykit.site/) · **Created by:** Abhinav Jha — [@AbhinavXJ on X](https://x.com/AbhinavXJ)

Everything runs locally in your browser. Files are never uploaded to a server.

### Why clone this?

Clone this repo if you want your own private, self-hosted copy of Jellykit: run all 551 tools on your own domain or offline device.
- **Fast & free to host** — a static site on Cloudflare, GitHub Pages, or any Node/static server costs ~nothing to serve.
- **Yours to change** — rebrand it, add or remove tools, tweak the UI, or deploy it on your own domain.

**Build on top of it:** Jellykit is a clean React + TypeScript starter for browser-only tools — fork it, add your own tools in `src/tools/<category>/`, register them in the lazy registry, and ship.

## Languages & stack
| Layer | Technology |
| --- | --- |
| Language | TypeScript 7, JavaScript |
| UI | React 19|
| Styling | Tailwind CSS |
| Deploy | Cloudflare Workers + GitHub Pages |

### Deploy options

**1. Cloudflare (deploy button)**

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button.svg)](https://deploy.workers.cloudflare.com/?url=https://github.com/htr-tech/jellykit)

**2. Cloudflare (manual deploy)**

```sh
npm install
npx cf auth login
npm run deploy:dry   # build + validate (locally)
npm run deploy       # build + deploy ./dist to Cloudflare Workers
```

**3. Node (dev/server)**

```sh
npm install
npm run build        # production build into dist/
npm run preview      # serve dist/ at http://127.0.0.1:4173/
```

## License

MIT - see [LICENSE](LICENSE).
