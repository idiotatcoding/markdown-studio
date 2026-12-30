import { useState } from 'react';
import { openDocument } from '../documents/session';
import { focusEditor } from '../editor/activeEditor';
import { useVaultI18n, type VaultDictionary } from '../i18n/vault';
import { closeDialog } from '../state/dialog';
import type { DocumentId, DocumentSummary } from '../types';
import type { Fragment, SearchResult } from './search';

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

export function Result({ result, name, selected, onSelect }: ResultProps) {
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
export function Recent({ docs }: { docs: readonly DocumentSummary[] }) {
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
