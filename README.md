# markdown-studio

Editor Markdown para el navegador, en desarrollo. El estado está en [PROGRESO.md](PROGRESO.md) y las decisiones en [docs/adr](docs/adr).

Requiere Node.js 24 o posterior.

```sh
npm install
npm run dev        # desarrollo
npm run typecheck && npm run lint && npm test
npm run build && npm run check:size
npm run test:e2e   # necesita el build y `npx playwright install chromium`
npm run measure:typing  # latencia al escribir; necesita el build y Chromium
npm run lhci       # necesita el build y Chrome
```
