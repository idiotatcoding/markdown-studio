import { type Completion, type CompletionContext, type CompletionResult, pickedCompletion } from '@codemirror/autocomplete';
import { library } from '../documents/library';
import { session } from '../documents/session';
import { createResolver, linkTo } from './links';

/** Documentos que se pueden enlazar tras escribir `[[`. */
export function completeLink(context: CompletionContext): CompletionResult | null {
  const typed = context.matchBefore(/\[\[[^[\]|]*$/);
  const { doc: current } = session.get();
  if (!typed || !current) return null;
  const { docs } = library.get();
  const resolve = createResolver(docs);
  const options = docs.flatMap((doc): Completion[] => {
    if (doc.enPapelera || doc.id === current.id) return [];
    const target = linkTo(doc, resolve, current.carpeta);
    if (target === null) return [];
    return [
      {
        label: doc.nombre,
        detail: doc.carpeta,
        type: 'text',
        apply: (view, completion, from, to) => {
          // El editor puede haber cerrado ya los corchetes.
          const closed = /^\]{0,2}/.exec(view.state.sliceDoc(to, to + 2))?.[0].length ?? 0;
          view.dispatch({
            changes: { from, to: to + closed, insert: `${target}]]` },
            selection: { anchor: from + target.length + 2 },
            annotations: pickedCompletion.of(completion),
            userEvent: 'input.complete',
          });
        },
      },
    ];
  });
  return { from: typed.from + 2, options, validFor: /^[^[\]|]*$/ };
}
