import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { pasteImage, preparePage, pressMod } from './browser';

const DOCUMENT = `# Título

## Sección

Texto con **negrita**, [enlace](https://example.com), \`código\` y nota[^1].

[^1]: Nota al pie.

- [ ] pendiente
- [x] hecha

> [!NOTE]
> uno

> [!TIP]
> dos

> [!IMPORTANT]
> tres

> [!WARNING]
> cuatro

> [!CAUTION]
> cinco

> cita

| Izquierda | Centro | Derecha |
| :-------- | :----: | ------: |
| a         |   b    |       c |

\`\`\`js
// comentario
const suma = (a, b) => a + 10 + "texto";
class Uno extends Dos {}
\`\`\`

Fórmula $x^2$ y bloque:

$$
\\int_0^1 \\sqrt{x} \\, dx
$$

\`\`\`mermaid
flowchart LR
  A[Uno] --> B[Dos]
\`\`\`
`;

const editor = (page: Page) => page.getByRole('textbox', { name: 'Editor de Markdown' });
const preview = (page: Page) => page.getByRole('region', { name: 'Vista previa' });
const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

/** En una columna hay que cambiar de vista para ver el resultado. */
async function showPreview(page: Page) {
  if (!isWide(page)) {
    await page.getByRole('radio', { name: 'Vista previa' }).check({ force: true });
  }
  await expect(preview(page)).toBeVisible();
}

/**
 * Vacía el editor con el teclado. `fill` selecciona de forma nativa y, en Android, CodeMirror lo toma
 * por un arrastre de los tiradores: durante un segundo no escribe la selección en el DOM.
 */
async function clear(page: Page) {
  await editor(page).focus();
  await pressMod(page, 'a');
  await page.keyboard.press('Delete');
  await expect(editor(page)).toHaveText('Escribe en Markdown');
}

let problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems = await preparePage(page);
  await page.goto('/');
  // El documento de bienvenida tiene sus propias pruebas en vault.spec.ts.
  await clear(page);
  await editor(page).blur();
});

test.afterEach(() => {
  // Incluye las infracciones de la CSP del worker, KaTeX y Mermaid.
  expect(problems).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`documento completo sin fallos de accesibilidad (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await editor(page).fill(DOCUMENT);
    await showPreview(page);
    await expect(page.locator('.katex').first()).toBeVisible();
    await expect(page.locator('.md-diagram svg')).toBeVisible();
    await expect(page.locator('.tok-keyword').first()).toBeVisible();
    // Los bloques lejanos no se miden hasta acercarse a ellos.
    const seen: unknown[] = [];
    await page.evaluate(() => {
      const log: string[] = ((window as unknown as { log: string[] }).log = []);
      document.addEventListener(
        'contentvisibilityautostatechange',
        (event) => {
          const { skipped } = event as ContentVisibilityAutoStateChangeEvent;
          log.push(`${(event.target as Element).firstElementChild?.className ?? '?'}:${skipped}`);
        },
        { capture: true },
      );
    });
    for (const block of await page.locator('.md-code, .md-table, .md-math-display').all()) {
      await block.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      seen.push(
        await block.evaluate((element) => {
          const own = element.closest('.md-block') as HTMLElement;
          const box = own.getBoundingClientRect();
          const pane = element.closest('.pane-preview') as HTMLElement;
          return JSON.stringify([
            element.className, box.top, box.height, innerHeight, pane.scrollTop, pane.scrollHeight,
            pane.clientHeight, getComputedStyle(own).contentVisibility, own.offsetHeight,
            element.checkVisibility({ contentVisibilityAuto: true }), own.checkVisibility({ contentVisibilityAuto: true }),
            document.visibilityState, CSS.supports('content-visibility', 'auto'),
            (window as unknown as { log: string[] }).log.splice(0).join(),
          ]);
        }),
      );
    }
    const unreachable = await page.locator('.md-code pre, .md-table').evaluateAll((blocks) =>
      blocks
        .filter((block) => block.scrollWidth > block.clientWidth && !block.hasAttribute('tabindex'))
        .map((block) => ({
          html: block.outerHTML.slice(0, 80),
          width: [block.scrollWidth, block.clientWidth],
          visible: block.checkVisibility({ contentVisibilityAuto: true }),
        })),
    );
    expect(unreachable, `visibles: ${seen.join('\n')}`).toEqual([]);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
      .analyze();
    expect(violations).toEqual([]);
    await expect(page.locator('td').nth(1)).toHaveCSS('text-align', 'center');
    await expect(page.locator('td').nth(2)).toHaveCSS('text-align', 'right');
  });
}

test('KaTeX y Mermaid solo se descargan si el documento los usa', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', (request) => urls.push(request.url()));
  await editor(page).fill('# Hola\n\ntexto');
  await showPreview(page);
  await expect(preview(page).getByRole('heading', { name: 'Hola' })).toBeVisible();
  expect(urls.filter((url) => /katex|mermaid/i.test(url))).toEqual([]);
  if (!isWide(page)) await page.getByRole('radio', { name: 'Editor' }).check({ force: true });
  await editor(page).fill('$x$');
  await showPreview(page);
  await expect(page.locator('.katex')).toBeVisible();
  expect(urls.some((url) => /katex/i.test(url))).toBe(true);
});

test('el HTML peligroso no se ejecuta ni deja rastro', async ({ page }) => {
  await editor(page).fill(
    '<img src=x onerror="window.pwned=1">\n\n<script>window.pwned=1</script>\n\n' +
      '<a href="javascript:window.pwned=1">a</a>\n\n<p style="position:fixed">fin</p>',
  );
  await showPreview(page);
  await expect(preview(page).getByText('fin')).toBeVisible();
  expect(await page.evaluate(() => 'pwned' in window)).toBe(false);
  await expect(page.locator('.md-content :is(script, [onerror], [style], a[href])')).toHaveCount(0);
});

test('marcar una tarea con el teclado cambia el texto y conserva el foco', async ({ page }) => {
  await editor(page).fill('- [ ] uno\n- [ ] dos');
  await showPreview(page);
  const box = page.getByRole('checkbox', { name: 'dos' });
  await box.focus();
  await page.keyboard.press('Space');
  await expect(box).toBeChecked();
  await expect(box).toBeFocused();
  await expect(page.locator('.cm-content')).toContainText('- [x] dos');
});

test('el scroll se sincroniza en los dos sentidos', async ({ page }) => {
  test.skip(!isWide(page), 'Solo hay dos paneles en escritorio');
  const sections = Array.from({ length: 60 }, (_, n) =>
    `## Sección ${n}\n\n${n % 7 === 0 ? '```\nuno\ndos\ntres\ncuatro\n```' : 'párrafo '.repeat(40)}`,
  );
  await editor(page).fill(sections.join('\n\n'));
  await expect(page.getByRole('heading', { name: 'Sección 59' })).toBeAttached();
  const scroller = page.locator('.cm-scroller');
  const visibleSection = () =>
    preview(page).evaluate((pane) => {
      const top = pane.getBoundingClientRect().top;
      const passed = [...pane.querySelectorAll('h2')].filter(
        (heading) => heading.getBoundingClientRect().top <= top + 80,
      );
      return Number(/\d+/.exec(passed.at(-1)?.textContent ?? '')?.[0] ?? -1);
    });
  const editorSection = () =>
    scroller.evaluate((element) => {
      const top = element.getBoundingClientRect().top;
      const lines = [...element.querySelectorAll('.cm-line')].filter(
        (line) => line.textContent.startsWith('## ') && line.getBoundingClientRect().top <= top + 80,
      );
      return Number(/\d+/.exec(lines.at(-1)?.textContent ?? '')?.[0] ?? -1);
    });

  await scroller.evaluate((element) => {
    element.scrollTop = element.scrollHeight / 2;
  });
  await expect
    .poll(async () => Math.abs((await visibleSection()) - (await editorSection())))
    .toBeLessThanOrEqual(1);
  expect(await visibleSection()).toBeGreaterThan(15);

  // Un salto justo después también cuenta: la supresión solo ignora correcciones pequeñas. Tampoco
  // lo anula que CodeMirror corrija su posición en el mismo fotograma.
  await preview(page).evaluate((element) => {
    const editor = document.querySelector('.cm-scroller');
    if (editor) editor.scrollTop += 6;
    element.scrollTop = element.scrollHeight / 4;
  });
  await expect
    .poll(async () => Math.abs((await visibleSection()) - (await editorSection())))
    .toBeLessThanOrEqual(1);
  expect(await editorSection()).toBeLessThan(25);

  await scroller.evaluate((element) => {
    element.scrollTop = 0;
  });
  await expect.poll(() => preview(page).evaluate((element) => element.scrollTop)).toBe(0);
});

for (const [name, first, second] of [
  ['la vista previa', '.pane-preview', '.cm-scroller'],
  ['el editor', '.cm-scroller', '.pane-preview'],
] as const) {
  test(`un salto en el otro panel mientras se alinea con ${name} no se deshace`, async ({ page }) => {
    test.skip(!isWide(page), 'Solo hay dos paneles en escritorio');
    await page.locator('input[type=file]').first().setInputFiles({
      name: 'saltos.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from(
        Array.from({ length: 80 }, (_, n) => `## Sección ${n}\n\n${'párrafo '.repeat(40)}`).join('\n\n'),
      ),
    });
    await expect(page.getByRole('heading', { name: 'Sección 79' })).toBeAttached();
    await page.evaluate(
      async ([from, to]) => {
        const element = (selector: string) => document.querySelector(selector) as HTMLElement;
        const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
        element(from).scrollTop = element(from).scrollHeight / 2;
        await nextFrame();
        await nextFrame();
        // Entre dos fotogramas, como el scroll de una persona: su evento llega antes que el diseño.
        await new Promise((resolve) => setTimeout(resolve));
        element(to).scrollTop = 0;
      },
      [first, second] as const,
    );
    // Se espera a que acabe la alineación: el salto podría deshacerse después.
    await page.waitForTimeout(500);
    for (const selector of [first, second]) {
      expect(await page.locator(selector).evaluate((element) => element.scrollTop)).toBe(0);
    }
  });
}

// Al calcular las alturas reales, la vista previa se mueve sola: no debe arrastrar al editor.
for (const pause of [310, 340, 370]) {
  test(`ir al principio ${pause} ms después de escribir no se deshace`, async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(!isWide(page), 'Solo hay dos paneles en escritorio');
    // Solo Chromium permite frenar la CPU.
    if (browserName === 'chromium') {
      const client = await context.newCDPSession(page);
      await client.send('Emulation.setCPUThrottlingRate', { rate: 3 });
    }
    await editor(page).focus();
    await page.keyboard.insertText(
      Array.from({ length: 80 }, (_, n) => `párrafo ${n}`).join('\n\n'),
    );
    await page.waitForTimeout(pause);
    await pressMod(page, 'Home');
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(500);
    await expect(page.locator('.cm-activeLine')).toHaveText('párrafo 3');
  });
}

test('en un documento largo, la vista previa se alinea aunque sus alturas sean estimadas', async ({
  page,
}) => {
  test.skip(!isWide(page), 'Solo hay dos paneles en escritorio');
  // Bloques de alturas muy distintas, casi todos lejos de la vista.
  const sections = Array.from({ length: 250 }, (_, n) =>
    `## Sección ${n}\n\n${'párrafo '.repeat(1 + (n % 9) * 12)}\n\n- uno\n- dos`,
  );
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'largo.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(sections.join('\n\n')),
  });
  await expect(page.getByRole('heading', { name: 'Sección 249' })).toBeAttached();
  const distance = () =>
    page.evaluate(() => {
      const top = document.querySelector('.cm-scroller')?.getBoundingClientRect().top ?? 0;
      const line = [...document.querySelectorAll('.cm-lineNumbers .cm-gutterElement')].find(
        (item) => item.getBoundingClientRect().bottom > top + 1 && item.textContent !== '',
      );
      const block = [...document.querySelectorAll('.md-block')].find(
        (item) => item.getBoundingClientRect().bottom > top + 1,
      );
      return Math.abs(Number(line?.textContent) - 1 - Number(block?.getAttribute('data-line')));
    });
  for (const part of [0.5, 0.8, 0.3]) {
    await page.locator('.cm-scroller').evaluate((element, fraction) => {
      element.scrollTop = element.scrollHeight * fraction;
    }, part);
    // Una sección ocupa siete líneas.
    await expect.poll(distance).toBeLessThanOrEqual(3);
  }
});

test('barra de herramientas con teclado, ratón e historial', async ({ page }) => {
  await editor(page).fill('hola');
  await pressMod(page, 'a');
  await page.getByRole('button', { name: 'Negrita' }).click();
  await expect(editor(page)).toHaveText('**hola**');
  await expect(editor(page)).toBeFocused();
  await pressMod(page, 'b');
  await expect(editor(page)).toHaveText('hola');

  const undo = page.getByRole('button', { name: 'Deshacer' });
  await undo.click();
  await expect(editor(page)).toHaveText('**hola**');

  await page.getByRole('button', { name: 'Negrita' }).focus();
  await page.keyboard.press('End');
  await expect(page.getByRole('button', { name: /Typewriter/ })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button', { name: 'Encabezado 1' })).toBeFocused();
});

test('comandos con / e inserción de plantillas', async ({ page }) => {
  await editor(page).click();
  await page.keyboard.type('/tab');
  await expect(page.getByRole('option', { name: /\/tabla/ })).toBeVisible();
  await page.waitForTimeout(100); // CodeMirror ignora Intro justo al abrir la lista.
  await page.keyboard.press('Enter');
  await expect(page.locator('.cm-content')).toContainText('| Columna 1 | Columna 2 |');
});

test('los modos Focus y Typewriter actúan y se recuerdan', async ({ page }) => {
  await editor(page).focus();
  await page.keyboard.insertText(
    Array.from({ length: 80 }, (_, n) => `párrafo ${n}`).join('\n\n'),
  );
  await page.getByRole('button', { name: /Focus/ }).click();
  await page.getByRole('button', { name: /Typewriter/ }).click();
  await editor(page).focus();
  await pressMod(page, 'Home');
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown');
  await expect(page.locator('.cm-activeLine')).toHaveText('párrafo 3');
  await expect(page.locator('.cm-activeLine')).not.toHaveClass(/cm-dimmed/);
  await expect(page.locator('.cm-line.cm-dimmed').first()).toBeAttached();
  const offset = await page.evaluate(() => {
    const center = (selector: string) => {
      const box = document.querySelector(selector)?.getBoundingClientRect();
      return box ? box.top + box.height / 2 : 0;
    };
    return Math.abs(center('.cm-activeLine') - center('.cm-scroller'));
  });
  expect(offset).toBeLessThan(30);
  const { violations } = await new AxeBuilder({ page }).include('.pane-editor').analyze();
  expect(violations).toEqual([]);
  await page.reload();
  await expect(page.getByRole('button', { name: /Focus/ })).toHaveAttribute('aria-pressed', 'true');
});

test('una captura del portapapeles se pega con el teclado', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // El navegador solo deja copiar al pulsar algo.
  await page.evaluate(() => {
    const button = document.createElement('button');
    button.textContent = 'copiar';
    button.style.cssText = 'position:fixed;inset:0 auto auto 0;z-index:99';
    button.onclick = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 8;
      const image = new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Sin imagen'));
        });
      });
      void navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]).then(() => {
        button.textContent = 'copiada';
      });
    };
    document.body.append(button);
  });
  await page.getByRole('button', { name: 'copiar' }).click();
  const done = page.getByRole('button', { name: 'copiada' });
  await expect(done).toBeVisible();
  await done.evaluate((element) => {
    element.remove();
  });
  await editor(page).focus();
  await page.keyboard.press('ControlOrMeta+V');
  await expect(editor(page)).toContainText(/!\[.*\]\(asset:/);
});

test('una imagen pegada se guarda y se ve', async ({ page }) => {
  await editor(page).focus();
  await pasteImage(editor(page));
  await expect(editor(page)).toContainText('![foto](asset:');
  await showPreview(page);
  const image = page.getByAltText('foto');
  await expect(image).toHaveAttribute('src', /^blob:/);
  await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(8);
});

test('un documento ancho no desborda la página', async ({ page }) => {
  const row = `|${' muy-largo-de-verdad |'.repeat(15)}`;
  await editor(page).fill(
    `${row}\n|${' --- |'.repeat(15)}\n${row}\n\n\`\`\`\n${'x'.repeat(400)}\n\`\`\`\n\n${'palabra'.repeat(80)}`,
  );
  await showPreview(page);
  await expect(page.locator('.md-table')).toHaveAttribute('tabindex', '0');
  for (const width of isWide(page) ? [1024, 1280] : [320]) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(() => {
      const pane = document.querySelector('.pane-preview');
      const root = document.documentElement;
      return [
        root.scrollWidth - root.clientWidth,
        (pane?.scrollWidth ?? 0) - (pane?.clientWidth ?? 0),
      ];
    });
    expect(overflow).toEqual([0, 0]);
  }
});
