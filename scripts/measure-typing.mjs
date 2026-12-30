/**
 * Mide lo que tarda cada pulsación con un documento de 100 KB y la CPU ralentizada 4 veces.
 * Necesita el build. No va en la CI: el resultado depende de la máquina y de su carga.
 *
 * Uso: npm run measure:typing -- [editor|split|formatted] [pulsaciones] [ralentización]
 */
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const [mode = 'split', count = '80', rate = '4'] = process.argv.slice(2);
const LIMIT = 50;

const section = (n) => `## Sección ${n}

Un párrafo con **negrita**, *cursiva*, \`código\` y un [enlace](https://example.com/${n}). Tiene
varias líneas para parecerse a un documento de verdad, con texto corriente y alguna cita.

- Primer elemento de la lista
- Segundo elemento, con \`código\`
  - [ ] Una tarea anidada

> Una cita de una sola línea.

| Nombre | Valor |
|:-------|------:|
| a${n}  | ${n}  |

\`\`\`js
const valor${n} = [1, 2, 3].map((x) => x * ${n});
\`\`\`

`;

function sampleDocument(size) {
  let text = '# Documento de prueba\n\n';
  for (let n = 1; text.length < size; n++) text += section(n);
  return text;
}

const percentile = (values, p) =>
  [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * p))] ?? 0;

const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const executablePath = process.env.PLAYWRIGHT_CHROMIUM;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'es-ES',
    serviceWorkers: 'block',
  });
  await context.addInitScript((viewMode) => {
    const formatted = viewMode === 'formatted';
    const preferences = { viewMode: formatted ? 'editor' : viewMode, formatted };
    localStorage.setItem('markdown-studio:preferences', JSON.stringify(preferences));
  }, mode);
  const page = await context.newPage();
  await page.goto(server.resolvedUrls.local[0]);
  const text = sampleDocument(100_000);
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'medida.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(text),
  });
  while (!(await page.title()).startsWith('medida')) await page.waitForTimeout(50);
  const editor = page.getByRole('textbox', { name: 'Editor de Markdown' });
  await editor.click();
  await page.waitForTimeout(1500);
  // En mitad del documento, dentro de un párrafo.
  await page.locator('.cm-scroller').evaluate((node) => {
    node.scrollTop = node.scrollHeight / 2;
  });
  await page.waitForTimeout(500);
  await page.locator('.cm-line', { hasText: 'varias líneas para' }).first().click();

  const client = await context.newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: Number(rate) });
  await page.waitForTimeout(1500);

  const events = [];
  client.on('Tracing.dataCollected', ({ value }) => events.push(...value));
  await client.send('Tracing.start', {
    transferMode: 'ReportEvents',
    traceConfig: { includedCategories: ['devtools.timeline', 'toplevel'] },
  });
  const letters = 'lorem ipsum dolor sit amet ';
  for (let i = 0; i < Number(count); i++) {
    const letter = letters[i % letters.length];
    await page.keyboard.press(letter === ' ' ? 'Space' : letter);
    await page.waitForTimeout(90);
  }
  const done = new Promise((resolve) => client.once('Tracing.tracingComplete', resolve));
  await client.send('Tracing.end');
  await done;

  // La tarea del hilo principal que atiende la tecla, de principio a fin.
  const keys = events.filter(
    ({ name, args: data }) => name === 'EventDispatch' && data?.data?.type === 'keydown',
  );
  const tasks = events.filter(({ name, ph }) => /RunTask$/.test(name) && ph === 'X');
  const times = keys.map(({ ts, tid, pid }) => {
    const task = tasks.find(
      (item) => item.tid === tid && item.pid === pid && item.ts <= ts && item.ts + item.dur >= ts,
    );
    return (task?.dur ?? 0) / 1000;
  });
  if (times.length === 0 || times.includes(0)) throw new Error('La traza no tiene todas las teclas');
  const p95 = percentile(times, 0.95);
  console.log(
    `${p95 < LIMIT ? 'OK' : 'EXCEDIDO'} ${mode}, CPU ${rate}x: ${times.length} pulsaciones, ` +
      `p50 ${percentile(times, 0.5).toFixed(1)} ms, p95 ${p95.toFixed(1)} ms, ` +
      `máximo ${Math.max(...times).toFixed(1)} ms (límite ${LIMIT} ms)`,
  );
  if (p95 >= LIMIT) process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}
