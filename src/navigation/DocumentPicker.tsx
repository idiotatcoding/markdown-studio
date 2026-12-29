import { useMemo } from 'react';
import { library } from '../documents/library';
import { openDocument, session } from '../documents/session';
import { focusEditor } from '../editor/activeEditor';
import { useNavigationI18n } from '../i18n/navigation';
import { Picker } from './Picker';

/** Primero, los modificados más tarde. El que ya está abierto va al final. */
export default function DocumentPicker() {
  const n = useNavigationI18n();
  const { status, docs } = library.use();
  const currentId = session.use().doc?.id;
  const options = useMemo(() => {
    const visible = docs.filter(({ enPapelera }) => !enPapelera);
    return [
      ...visible.filter(({ id }) => id !== currentId),
      ...visible.filter(({ id }) => id === currentId),
    ].map(({ id, nombre, carpeta }) => ({
      label: nombre,
      detail: carpeta,
      run: async () => {
        if (id === currentId || (await openDocument(id))) focusEditor();
      },
    }));
  }, [docs, currentId]);
  return (
    <Picker
      label={n.searchDocuments}
      options={status === 'loading' ? null : options}
      empty={n.noDocuments}
      noMatch={n.noDocuments}
    />
  );
}
