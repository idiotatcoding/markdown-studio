import { useEffect, useState } from 'react';
import { library } from '../documents/library';
import { openDocument, session } from '../documents/session';
import { focusEditor } from '../editor/activeEditor';
import { useNavigationI18n } from '../i18n/navigation';
import { closeDialog } from '../state/dialog';
import type { DocumentId, DocumentSummary, WikiLink } from '../types';
import { type Backlink, findBacklinks } from './findBacklinks';

/** Documentos que enlazan al abierto. Se lleva a la línea del enlace. */
export default function Backlinks() {
  const n = useNavigationI18n();
  const { docs } = library.use();
  const id = session.use().doc?.id;
  const [found, setFound] = useState<{ id: DocumentId; links: Backlink[] | null } | null>(null);

  useEffect(() => {
    if (id === undefined) return;
    let current = true;
    findBacklinks(id, docs).then(
      (links) => {
        if (current) setFound({ id, links });
      },
      () => {
        if (current) setFound({ id, links: null });
      },
    );
    return () => {
      current = false;
    };
  }, [id, docs]);

  const open = (source: DocumentSummary, { from, to }: WikiLink) => {
    closeDialog();
    void openDocument(source.id, { from, to }).then((opened) => {
      if (opened) focusEditor();
    });
  };

  // Al cambiar de documento, los del anterior no sirven; al guardar, siguen a la vista.
  const links = id === undefined ? [] : found?.id === id ? found.links : undefined;
  if (links === undefined) return <p className="hint">{n.loading}...</p>;
  if (links === null) return <p role="alert">{n.backlinksFailed}</p>;
  if (links.length === 0) return <p className="hint">{n.noBacklinks}</p>;
  return (
    <ul className="backlinks">
      {links.map(({ source, links: own }) => (
        <li key={source.id}>
          <p>
            <strong>{source.nombre}</strong> {source.carpeta && <small>{source.carpeta}</small>}
          </p>
          <ul>
            {own.map((link) => (
              <li key={link.from}>
                <button
                  type="button"
                  className="fragment"
                  onClick={() => {
                    open(source, link);
                  }}
                >
                  {link.context}
                </button>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
