import { type SyntheticEvent, useId, useState } from 'react';
import { editDraft } from '../editor/editDraft';
import { useNavigationI18n } from '../i18n/navigation';
import { getDraftText } from '../state/draft';
import { findFrontmatter, PROPERTY_NAME } from './block';
import {
  addProperty,
  parseProperties,
  type Property,
  removeProperty,
  type Scalar,
  setProperty,
} from './yaml';
import './properties.css';

/** Escribe el YAML en el documento. Vacío quita el bloque entero. Devuelve false si no se puede. */
function writeYaml(yaml: string): boolean {
  const text = getDraftText();
  const block = findFrontmatter(text);
  if (!block) return false;
  if (yaml.trim() === '') {
    const rest = /^\n*/.exec(text.slice(block.end))?.[0].length ?? 0;
    editDraft(0, block.end + rest, '');
    return true;
  }
  // Con un `---` dentro, o sin una propiedad al principio, dejaría de ser frontmatter.
  if (findFrontmatter(`---\n${yaml}\n---\n`)?.yaml !== yaml) return false;
  // Vacío no tiene ninguna línea entre los guiones.
  editDraft(block.from, block.to, block.yaml === '' ? `${yaml}\n` : yaml);
  return true;
}

/** Los elementos que no cambian conservan su tipo: `2` sigue siendo un número. */
function toList(text: string, previous: readonly Scalar[]): Scalar[] {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => previous.find((old) => String(old) === item) ?? item);
}

function toScalar(text: string, previous: Scalar): Scalar {
  if (typeof previous === 'number' && text.trim() !== '' && String(Number(text)) === text.trim()) {
    return Number(text);
  }
  return previous === null && text === '' ? null : text;
}

interface FieldProps {
  id: string;
  property: Property;
  readOnly: boolean;
  onChange: (value: Scalar | Scalar[]) => boolean;
}

/** Se aplica al salir del campo o con Intro, no en cada tecla. */
function Field({ id, property, readOnly, onChange }: FieldProps) {
  const n = useNavigationI18n();
  const { kind, value } = property;
  const source = kind === 'list' ? (value as Scalar[]).join(', ') : String((value as Scalar) ?? '');
  const [text, setText] = useState(source);
  // El documento puede cambiar desde el editor o al deshacer.
  const [known, setKnown] = useState(source);
  if (known !== source) {
    setKnown(source);
    setText(source);
  }
  if (kind === 'other') return <p id={id}>{n.onlyRaw}</p>;
  if (kind === 'boolean') {
    return (
      <input
        id={id}
        type="checkbox"
        checked={value === true}
        disabled={readOnly}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
    );
  }
  const commit = () => {
    if (text === source) return;
    const next =
      kind === 'list' ? toList(text, value as Scalar[]) : toScalar(text, value as Scalar);
    if (!onChange(next)) setText(source);
  };
  const shared = {
    id,
    className: 'input',
    value: text,
    readOnly,
    onBlur: commit,
    'aria-describedby': kind === 'list' ? `${id}-hint` : undefined,
  };
  return (
    <div>
      {source.includes('\n') ? (
        <textarea
          {...shared}
          rows={3}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
      ) : (
        <input
          {...shared}
          type="text"
          autoComplete="off"
          onChange={(event) => {
            setText(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) commit();
          }}
        />
      )}
      {kind === 'list' && (
        <p id={`${id}-hint`} className="hint">
          {n.listHint}
        </p>
      )}
    </div>
  );
}

function AddProperty({ taken, onAdd }: { taken: string[]; onAdd: (key: string, text: string) => boolean }) {
  const n = useNavigationI18n();
  const id = useId();
  const [key, setKey] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    const name = key.trim();
    if (!PROPERTY_NAME.test(name)) setError(n.invalidName);
    else if (taken.includes(name)) setError(n.repeatedName);
    else if (!onAdd(name, text.trim())) setError(n.cannotEdit);
    else {
      setKey('');
      setText('');
      setError('');
    }
    document.getElementById(`${id}-key`)?.focus();
  };
  return (
    <form className="property-add" onSubmit={submit}>
      <label htmlFor={`${id}-key`}>{n.propertyName}</label>
      <input
        id={`${id}-key`}
        className="input"
        autoComplete="off"
        value={key}
        aria-invalid={error !== ''}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => {
          setKey(event.target.value);
        }}
      />
      <label htmlFor={`${id}-value`}>{n.propertyValue}</label>
      <input
        id={`${id}-value`}
        className="input"
        autoComplete="off"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
      />
      <button type="submit" className="button">
        {n.addProperty}
      </button>
      {error && (
        <p id={`${id}-error`} className="field-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

interface RawProps {
  yaml: string;
  readOnly: boolean;
  onApply: (yaml: string) => boolean;
}

function RawEditor({ yaml, readOnly, onApply }: RawProps) {
  const n = useNavigationI18n();
  const id = useId();
  const [text, setText] = useState(yaml);
  const [known, setKnown] = useState(yaml);
  const [refused, setRefused] = useState(false);
  if (known !== yaml) {
    // Lo que se esté escribiendo aquí no se pierde porque cambie el documento.
    if (text === known) setText(yaml);
    setKnown(yaml);
  }
  const parsed = text.trim() === '' ? null : parseProperties(text);
  let error = '';
  if (parsed && !parsed.ok) error = n.invalidYaml(parsed.line);
  else if (refused) error = n.notProperties;
  return (
    <form
      className="property-raw"
      onSubmit={(event) => {
        event.preventDefault();
        const clean = text.replace(/\n+$/, '');
        if (error === '') setRefused(!onApply(clean));
      }}
    >
      <label htmlFor={id}>{n.rawLabel}</label>
      <textarea
        id={id}
        className="input"
        rows={6}
        spellCheck={false}
        readOnly={readOnly}
        value={text}
        aria-invalid={error !== ''}
        aria-describedby={`${id}-error`}
        onChange={(event) => {
          setText(event.target.value);
          setRefused(false);
        }}
      />
      <p id={`${id}-error`} className="field-error" role="status">
        {error}
      </p>
      {!readOnly && (
        <button type="submit" className="button" aria-disabled={error !== '' || text === yaml}>
          {n.apply}
        </button>
      )}
    </form>
  );
}

export default function PropertiesEditor({ yaml, readOnly }: { yaml: string; readOnly: boolean }) {
  const n = useNavigationI18n();
  const id = useId();
  const [raw, setRaw] = useState(false);
  const [failed, setFailed] = useState(false);
  const parsed = parseProperties(yaml);

  /** Parte del texto actual del documento, que puede ir por delante de `yaml`. */
  const change = (edit: (current: string) => string | null): boolean => {
    const current = findFrontmatter(getDraftText())?.yaml;
    const next = current === undefined ? null : edit(current);
    const done = next !== null && writeYaml(next);
    setFailed(!done);
    return done;
  };

  if (!parsed.ok || raw) {
    return (
      <div className="properties-body">
        <RawEditor yaml={yaml} readOnly={readOnly} onApply={writeYaml} />
        {parsed.ok && (
          <button
            type="button"
            className="button"
            onClick={() => {
              setRaw(false);
            }}
          >
            {n.backToForm}
          </button>
        )}
      </div>
    );
  }
  const { properties } = parsed;
  return (
    <div className="properties-body">
      {properties.map((property, index) => (
        <div key={property.key} className="property">
          <label htmlFor={`${id}-${index}`}>{property.key}</label>
          <Field
            id={`${id}-${index}`}
            property={property}
            readOnly={readOnly}
            onChange={(value) => change((current) => setProperty(current, property.key, value))}
          />
          {!readOnly && (
            <button
              type="button"
              className="button"
              aria-label={n.removeProperty(property.key)}
              onClick={() => {
                change((current) => removeProperty(current, property.key));
              }}
            >
              {n.remove}
            </button>
          )}
        </div>
      ))}
      {failed && (
        <p className="field-error" role="alert">
          {n.cannotEdit}
        </p>
      )}
      {!readOnly && (
        <AddProperty
          taken={properties.map(({ key }) => key)}
          onAdd={(key, text) => change((current) => addProperty(current, key, text))}
        />
      )}
      <button
        type="button"
        className="button"
        onClick={() => {
          setFailed(false);
          setRaw(true);
        }}
      >
        {n.editRaw}
      </button>
    </div>
  );
}
