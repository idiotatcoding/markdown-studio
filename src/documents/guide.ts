import { getPreferences, setPreferences } from '../state/preferences';
import { WIDE_LAYOUT } from '../state/useMediaQuery';
import type { Locale } from '../types';
import { addWithUniqueNames, attempt } from './actions';
import { clearFilters } from './filters';
import { library } from './library';
import { buildDocument } from './model';
import { openDocument } from './session';

/** Los mismos archivos que se leen en el repositorio. */
const GUIDES: Record<Locale, { nombre: string; load: () => Promise<{ default: string }> }> = {
  es: { nombre: 'Guía de Markdown Studio', load: () => import('../../docs/guia.md?raw') },
  en: { nombre: 'Markdown Studio guide', load: () => import('../../docs/guide.md?raw') },
};

/** Es un documento más: se puede subrayar, completar o borrar. Si ya está, se abre ese. */
export async function openGuide(): Promise<void> {
  await attempt(async () => {
    const { nombre, load } = GUIDES[getPreferences().locale];
    let doc = library.get().docs.find((other) => other.nombre === nombre && !other.enPapelera);
    if (!doc) {
      const { default: contenido } = await load();
      [doc] = await addWithUniqueNames([await buildDocument({ nombre, contenido })]);
    }
    if (!doc) return;
    clearFilters();
    // Es para leer. En una pantalla ancha ya se ven el texto y el resultado.
    if ((await openDocument(doc.id)) && !matchMedia(WIDE_LAYOUT).matches) {
      setPreferences({ viewMode: 'preview' });
    }
  });
}
