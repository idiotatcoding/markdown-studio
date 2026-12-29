import { useEffect, useRef, useState } from 'react';
import { applyContents } from '../documents/actions';
import { library } from '../documents/library';
import { getAllDocuments } from '../documents/repository';
import { flush, openDocument } from '../documents/session';
import { focusEditor } from '../editor/activeEditor';
import { useI18n } from '../i18n';
import { useVaultI18n, type VaultDictionary } from '../i18n/vault';
import { closeDialog } from '../state/dialog';
import { notify } from '../state/notice';
import { sha256 } from '../storage/hash';
import type { DocumentId, DocumentSummary } from '../types';
import type { Fragment, SearchQuery, SearchResult } from './search';
import { SearchClient, type SearchOutcome } from './searchClient';

const DELAY = 200;
const SHOWN_DOCUMENTS = 50;
const SHOWN_FRAGMENTS = 3;
const SHOWN_RECENT = 8;

async function show(id: DocumentId, fragment?: Fragment): Promise<void> {
  if (!(await openDocument(id, fragment && { from: fragment.from, to: fragment.to }))) return;
  closeDialog();
  focusEditor();
}

function FragmentText({ fragment, v }: { fragment: Fragment; v: VaultDictionary }) {
  const { before, match, after, replacement } = fragment;
  return (
    <>
      {before}
      {replacement === null ? (
        <mark>{match}</mark>
      ) : (
        <>
          <del aria-label={v.removedText(match)}>{match}</del>
          <ins aria-label={v.addedText(replacement)}>{replacement}</ins>
        </>
      )}
      {after}
    </>
  );
}

interface ResultProps {
  result: SearchResult;
  name: string;
  /** null si no hay nada que reemplazar. */
  selected: boolean | null;
  onSelect: (selected: boolean) => void;
}

function Result({ result, name, selected, onSelect }: ResultProps) {
  const v = useVaultI18n();
  const [all, setAll] = useState(false);
  const fragments = all ? result.fragments : result.fragments.slice(0, SHOWN_FRAGMENTS);
  const open = (fragment?: Fragment) => () => {
    void show(result.id, fragment);
  };
  return (
    <li className="search-result">
      <div className="search-title">
        {selected !== null && (
          <input
            type="checkbox"
            checked={selected}
            aria-label={v.replaceIn(name)}
            onChange={(event) => {
              onSelect(event.target.checked);
            }}
          />
        )}
        <button type="button" className="link-button" onClick={open()}>
          {name}
        </button>
        <span>{v.matches(result.count)}</span>
      </div>
      {result.tags.length > 0 && <p>{v.matchingTags(result.tags.join(', '))}</p>}
      <ul>
        {fragments.map((fragment) => (
          <li key={fragment.from}>
            <button type="button" className="fragment" onClick={open(fragment)}>
              <FragmentText fragment={fragment} v={v} />
            </button>
          </li>
        ))}
      </ul>
      {!all && result.fragments.length > SHOWN_FRAGMENTS && (
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setAll(true);
          }}
        >
          {v.showMore(result.fragments.length - SHOWN_FRAGMENTS)}
        </button>
      )}
    </li>
  );
}

/** Hasta que se escribe algo, los últimos documentos: lo que se busca suele ser reciente. */
function Recent({ docs }: { docs: readonly DocumentSummary[] }) {
  const v = useVaultI18n();
  const recent = docs
    .filter(({ enPapelera }) => !enPapelera)
    .sort((a, b) => b.modificado - a.modificado)
    .slice(0, SHOWN_RECENT);
  if (recent.length === 0) return null;
  return (
    <section>
      <h3>{v.recent}</h3>
      <ul className="search-results">
        {recent.map(({ id, nombre, carpeta }) => (
          <li key={id} className="search-title">
            <button type="button" className="link-button" onClick={() => void show(id)}>
              {nombre}
            </button>
            <span>{carpeta}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const readDocuments = async () => (await getAllDocuments()).filter((doc) => !doc.enPapelera);

export default function SearchDialog() {
  const t = useI18n();
  const v = useVaultI18n();
  const { docs } = library.use();
  const client = useRef<SearchClient>(null);
  const [query, setQuery] = useState<SearchQuery>({
    text: '',
    regex: false,
    matchCase: false,
    favorites: false,
    replacement: null,
  });
  /** Con la consulta de la que sale: la vista previa de otra no se puede aplicar. */
  const [outcome, setOutcome] = useState<{ query: SearchQuery; value: SearchOutcome } | null>(null);
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [applying, setApplying] = useState(false);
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

  const update = (patch: Partial<SearchQuery>) => {
    setQuery((previous) => ({ ...previous, ...patch }));
    setExcluded(new Set());
  };

  const value = query.text ? outcome?.value : undefined;
  const results = value?.kind === 'results' ? value.results : [];
  const shown = results.slice(0, SHOWN_DOCUMENTS);
  const names = new Map(docs.map(({ id, nombre }) => [id, nombre]));
  const chosen = shown.filter(({ id, replaced }) => replaced !== null && !excluded.has(id));
  const total = chosen.reduce((sum, { count }) => sum + count, 0);
  const fresh = outcome?.query === query;

  const replaceAll = async () => {
    setApplying(true);
    const changes = await Promise.all(
      chosen.map(async ({ id, base, replaced }) => {
        const contenido = replaced ?? '';
        return { id, base, contenido, contentHash: await sha256(contenido) };
      }),
    );
    const changed = await applyContents(changes, 'before-replace');
    setApplying(false);
    if (!changed) return;
    notify(v.replaced(changed.length, changes.length - changed.length));
  };

  let status = '';
  if (value?.kind === 'invalid') status = v.invalidRegex;
  else if (value?.kind === 'timeout') status = v.searchTimeout;
  else if (value?.kind === 'failed') status = t.actionFailed;
  else if (value) {
    status = v.resultCount(
      results.reduce((sum, { count }) => sum + count, 0),
      results.length,
    );
  }

  return (
    <form
      className="search"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <label>
        {v.searchFor}
        <input
          type="search"
          className="input"
          autoFocus
          data-autofocus
          spellCheck={false}
          value={query.text}
          onChange={(event) => {
            update({ text: event.target.value });
          }}
        />
      </label>
      <div className="options">
        {(
          [
            ['regex', v.regex],
            ['matchCase', v.matchCase],
            ['favorites', v.onlyFavorites],
          ] as const
        ).map(([name, label]) => (
          <label key={name}>
            <input
              type="checkbox"
              checked={query[name]}
              onChange={(event) => {
                update({ [name]: event.target.checked });
              }}
            />
            {label}
          </label>
        ))}
        <label>
          <input
            type="checkbox"
            checked={query.replacement !== null}
            onChange={(event) => {
              update({ replacement: event.target.checked ? '' : null });
            }}
          />
          {v.replace}
        </label>
      </div>
      {query.replacement !== null && (
        <>
          <label>
            {v.replaceWith}
            <input
              type="text"
              className="input"
              spellCheck={false}
              value={query.replacement}
              onChange={(event) => {
                update({ replacement: event.target.value });
              }}
            />
          </label>
          <p className="hint">{query.regex ? v.replaceHintRegex : v.replaceHint}</p>
          <button
            type="button"
            className="button button-primary"
            disabled={applying || !fresh || chosen.length === 0}
            onClick={() => void replaceAll()}
          >
            {v.replaceAll(total, chosen.length)}
          </button>
        </>
      )}
      <p role="status">{status}</p>
      {results.length > SHOWN_DOCUMENTS && (
        <p className="hint">{v.onlyFirst(SHOWN_DOCUMENTS, results.length)}</p>
      )}
      {!query.text && <Recent docs={docs} />}
      <ul className="search-results">
        {shown.map((result) => (
          <Result
            key={result.id}
            result={result}
            name={names.get(result.id) ?? t.untitled}
            selected={result.replaced === null ? null : !excluded.has(result.id)}
            onSelect={(selected) => {
              setExcluded((previous) => {
                const next = new Set(previous);
                if (selected) next.delete(result.id);
                else next.add(result.id);
                return next;
              });
            }}
          />
        ))}
      </ul>
    </form>
  );
}
