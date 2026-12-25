# FORME

An interactive 3D fashion studio in the browser. Dress a faceless mannequin with your own proportions, keep a digital wardrobe, plan outfits and make fashion posters.

**Live version:** https://123jols.github.io/FORME/

FORME is still in development. Some features are unfinished, see [PROJECT_STATUS.md](PROJECT_STATUS.md) and [TASKS.md](TASKS.md).

## Run it

You need a current version of Node.js.

```bash
npm install
npm run dev
```

Open http://localhost:3000. No keys are needed: without an account, everything you make stays in your browser. Optional settings for accounts and AI are described in [.env.example](.env.example).

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e   # needs the dev server running
npm run build
```

## The live version

GitHub Pages only serves files, so the live version has no accounts, sharing, AI service, link import or offline support. Everything else runs in the visitor's browser. The full app needs a Node.js host.

`npm run build:pages` builds the live version into `.pages/out`, which is published from the `gh-pages` branch.

## More

- [Architecture](docs/ARCHITECTURE.md)
- [Security and privacy](docs/SECURITY.md)
- [3D asset rules](docs/ASSET_CONTRACT.md)
- [Asset sources and licences](public/assets/LICENSES.json)
- [Local vision models](docs/MODELS.md)
