import { useState } from 'react';
import { applyContents } from '../documents/writes';
import { library } from '../documents/library';
import { useI18n } from '../i18n';
import { useVaultI18n } from '../i18n/vault';
import { notify } from '../state/notice';
import { sha256 } from '../storage/hash';
import { Recent, Result } from './results';
import type { SearchQuery } from './search';
import { useSearch } from './useSearch';

const SHOWN_DOCUMENTS = 50;

export default function SearchDialog() {
  const t = useI18n();
  const v = useVaultI18n();
  const { docs } = library.use();
  const [query, setQuery] = useState<SearchQuery>({
    text: '',
    regex: false,
    matchCase: false,
    favorites: false,
    replacement: null,
  });
  const outcome = useSearch(query);
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [applying, setApplying] = useState(false);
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
