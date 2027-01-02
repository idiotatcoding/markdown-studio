import { editDraft } from '../editor/editDraft';
import { getDraftText } from '../state/draft';
import { createStore } from '../state/store';
import { findFrontmatter } from './block';

export const propertiesOpen = createStore(false);

/** Abre las propiedades. Si el documento no tiene, empieza por el título. */
export function showProperties(title: string): void {
  propertiesOpen.set(true);
  // Entre comillas dobles, cualquier nombre es YAML válido.
  if (!findFrontmatter(getDraftText())) editDraft(0, 0, `---\ntitle: ${JSON.stringify(title)}\n---\n\n`);
}
