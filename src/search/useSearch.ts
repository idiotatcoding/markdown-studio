import { useEffect, useRef, useState } from 'react';
import { library } from '../documents/library';
import { getAllDocuments } from '../documents/repository';
import { flush } from '../documents/session';
import type { SearchQuery } from './search';
import { SearchClient, type SearchOutcome } from './searchClient';

const DELAY = 200;

const readDocuments = async () => (await getAllDocuments()).filter((doc) => !doc.enPapelera);

/** Busca en todos los documentos cuando se deja de escribir. null hasta la primera respuesta. */
export function useSearch(query: SearchQuery): { query: SearchQuery; value: SearchOutcome } | null {
  const { docs } = library.use();
  const client = useRef<SearchClient>(null);
  /** Con la consulta de la que sale: la vista previa de otra no se puede aplicar. */
  const [outcome, setOutcome] = useState<{ query: SearchQuery; value: SearchOutcome } | null>(null);
  const pending = useRef(query);
  /** Lista de la que salen los documentos que ya tiene el worker. */
  const loaded = useRef<typeof docs>(null);

  // Se vuelve a leer si cambia algún documento con la ventana abierta.
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      const search = async () => {
        if (!client.current) {
          const created = new SearchClient([], (value) => {
            setOutcome({ query: pending.current, value });
          });
          client.current = created;
        }
        await flush(); // Busca también en lo que se acaba de escribir.
        const latest = library.get().docs;
        if (loaded.current !== latest) {
          client.current.setDocuments(await readDocuments());
          loaded.current = latest;
        }
        if (!current) return;
        pending.current = query;
        client.current.search(query);
      };
      search().catch(() => {
        if (current) setOutcome({ query, value: { kind: 'failed' } });
      });
    }, DELAY);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, docs]);

  useEffect(
    () => () => {
      client.current?.dispose();
      client.current = null;
      loaded.current = null;
    },
    [],
  );
  return outcome;
}
