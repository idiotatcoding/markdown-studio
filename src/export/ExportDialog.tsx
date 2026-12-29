import { type SyntheticEvent, useEffect, useId, useRef, useState } from 'react';
import { DEFAULT_THEME, MAX_NAME } from '../documents/model';
import { session } from '../documents/session';
import { useI18n } from '../i18n';
import { useStudioI18n } from '../i18n/studio';
import { getDraftText } from '../state/draft';
import { usePreferences } from '../state/preferences';
import { customThemes } from '../themes/library';
import { resolveTheme } from '../themes/presets';
import type { ExportStep } from './blocks';
import './export.css';
import { baseName, exportDocument, type ExportFormat } from './exportDocument';

const FORMATS: readonly ExportFormat[] = ['md', 'zip', 'html', 'pdf'];

export default function ExportDialog() {
  const t = useI18n();
  const s = useStudioI18n();
  const id = useId();
  const { locale } = usePreferences();
  const { doc } = session.use();
  const custom = customThemes.use() ?? [];
  const [name, setName] = useState(doc?.nombre ?? t.untitled);
  const [format, setFormat] = useState<ExportFormat>('html');
  const [progress, setProgress] = useState<{ step: ExportStep; value: number } | null>(null);
  const [status, setStatus] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const running = useRef<AbortController>(null);
  // Al cerrar la ventana se cancela.
  useEffect(() => () => running.current?.abort(), []);

  const fileName = `${baseName(name)}.${format}`;
  const hasAssets = /asset:[\w-]/.test(getDraftText());

  const submit = async (event: SyntheticEvent) => {
    event.preventDefault();
    if (running.current) {
      running.current.abort();
      return;
    }
    const controller = new AbortController();
    running.current = controller;
    setStatus([]);
    setFailed(false);
    try {
      const images = await exportDocument({
        name,
        format,
        markdown: getDraftText(),
        locale,
        theme: resolveTheme(doc?.temaId ?? DEFAULT_THEME, custom),
        signal: controller.signal,
        onProgress: (step, done, total) => {
          if (!controller.signal.aborted) setProgress({ step, value: done / total });
        },
      });
      const { remoteImages = 0, missingImages = 0 } = images ?? {};
      setStatus([
        // Del PDF no se sabe si se ha llegado a guardar.
        ...(format === 'pdf' ? [] : [s.exported(fileName)]),
        ...(format === 'html' && remoteImages > 0 ? [s.remoteImages(remoteImages)] : []),
        ...(missingImages > 0 ? [s.missingImages(missingImages)] : []),
      ]);
    } catch {
      if (controller.signal.aborted) setStatus([s.exportCancelled]);
      else setFailed(true);
    } finally {
      running.current = null;
      setProgress(null);
    }
  };

  return (
    <form className="form" onSubmit={(event) => void submit(event)}>
      <fieldset className="export-fields" disabled={progress !== null}>
        <label htmlFor={`${id}-name`}>{s.fileName}</label>
        <input
          id={`${id}-name`}
          className="input"
          autoComplete="off"
          maxLength={MAX_NAME}
          value={name}
          aria-describedby={`${id}-saved-as`}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <p id={`${id}-saved-as`} className="hint">
          {s.savedAs(fileName)}
        </p>
        <fieldset className="export-fields">
          <legend>{s.format}</legend>
          {FORMATS.map((value) => (
            <label key={value} className="export-format">
              <input
                type="radio"
                name={`${id}-format`}
                checked={format === value}
                onChange={() => {
                  setFormat(value);
                }}
              />
              <span>
                {s.formats[value]}
                <small>{s.formatHints[value]}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {format === 'md' && hasAssets && <p>{s.assetsNotInMarkdown}</p>}
      </fieldset>
      {progress && (
        <p className="export-progress">
          <progress aria-label={s.exporting} value={progress.value} />
          <span>{s.steps[progress.step]}</span>
        </p>
      )}
      <div role="status">
        {status.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      {failed && <p role="alert">{s.exportFailed}</p>}
      <div className="dialog-actions">
        {/* El mismo botón exporta y cancela: el foco no se pierde. */}
        <button type="submit" className="button button-primary">
          {progress ? s.cancelExport : t.export}
        </button>
      </div>
    </form>
  );
}
