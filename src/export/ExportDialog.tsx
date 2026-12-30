import { type SyntheticEvent, useEffect, useId, useRef, useState } from 'react';
import { DEFAULT_THEME, MAX_NAME } from '../documents/model';
import { session } from '../documents/session';
import { useI18n } from '../i18n';
import { useClassroomI18n } from '../i18n/classroom';
import { useShareI18n } from '../i18n/share';
import { useStudioI18n } from '../i18n/studio';
import { openDialog } from '../state/dialog';
import { getDraftText } from '../state/draft';
import { usePreferences } from '../state/preferences';
import { customThemes } from '../themes/library';
import { resolveTheme } from '../themes/presets';
import type { ExportStep } from './blocks';
import './export.css';
import { copyFormatted } from './copy';
import { COVER_FIELDS, readCover } from './cover';
import { baseName, createFile, exportDocument, type ExportFormat } from './exportDocument';
import { printsNumbers } from './pageNumbers';
import { isShareable, shareData } from './share';

const FORMATS: readonly ExportFormat[] = ['md', 'zip', 'html', 'pdf'];

export default function ExportDialog() {
  const t = useI18n();
  const s = useStudioI18n();
  const c = useClassroomI18n();
  const link = useShareI18n();
  const id = useId();
  const { locale } = usePreferences();
  const { doc } = session.use();
  const custom = customThemes.use() ?? [];
  const [name, setName] = useState(doc?.nombre ?? t.untitled);
  const [format, setFormat] = useState<ExportFormat>('html');
  const [progress, setProgress] = useState<{ step: ExportStep; value: number } | null>(null);
  const [status, setStatus] = useState<readonly string[]>([]);
  /** Explicación del fallo, o vacío. */
  const [failure, setFailure] = useState('');
  /** Preparado, a la espera de otra pulsación: el navegador solo comparte justo después de una. */
  const [ready, setReady] = useState<ShareData | null>(null);
  const [cover, setCover] = useState(() => readCover(getDraftText(), locale));
  // Con autoría es un trabajo para entregar: empieza con todo puesto.
  const [withCover, setWithCover] = useState(cover.author !== '');
  const [toc, setToc] = useState(cover.author !== '');
  const [numbers, setNumbers] = useState(true);
  const running = useRef<AbortController>(null);
  // Al cerrar la ventana se cancela.
  useEffect(() => () => running.current?.abort(), []);

  const fileName = `${baseName(name)}.${format}`;
  const hasAssets = /asset:[\w-]/.test(getDraftText());

  /** Mismo recorrido para exportar y para compartir: progreso, cancelación y lo que ha faltado. */
  const work = async (
    failed: string,
    task: (options: Parameters<typeof exportDocument>[0]) => Promise<readonly string[]>,
  ) => {
    const controller = new AbortController();
    running.current = controller;
    setStatus([]);
    setFailure('');
    try {
      const lines = await task({
        name,
        format,
        markdown: getDraftText(),
        locale,
        theme: resolveTheme(doc?.temaId ?? DEFAULT_THEME, custom),
        pdf: {
          cover: withCover ? { ...cover, title: cover.title || name } : null,
          toc,
          numbers,
        },
        signal: controller.signal,
        onProgress: (step, done, total) => {
          if (!controller.signal.aborted) setProgress({ step, value: done / total });
        },
      });
      setStatus(lines);
    } catch {
      if (controller.signal.aborted) setStatus([s.exportCancelled]);
      else setFailure(failed);
    } finally {
      running.current = null;
      setProgress(null);
    }
  };
  const missing = ({ remoteImages = 0, missingImages = 0 }) => [
    ...(format === 'html' && remoteImages > 0 ? [s.remoteImages(remoteImages)] : []),
    ...(missingImages > 0 ? [s.missingImages(missingImages)] : []),
  ];

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (running.current) {
      running.current.abort();
      return;
    }
    void work(s.exportFailed, async (options) => [
      // Del PDF no se sabe si se ha llegado a guardar.
      ...(format === 'pdf' ? [] : [s.exported(fileName)]),
      ...missing(await exportDocument(options)),
    ]);
  };

  const send = async (data: ShareData): Promise<readonly string[]> => {
    setReady(null);
    try {
      await navigator.share(data);
    } catch (error) {
      const { name: reason } = error as DOMException;
      if (reason === 'NotAllowedError') {
        setReady(data);
        return [s.shareReady];
      }
      if (reason !== 'AbortError') throw error; // Lo ha cerrado la persona.
    }
    return [];
  };
  const share = () =>
    work(s.shareFailed, async (options) => {
      if (ready) return send(ready);
      if (format === 'pdf') return [];
      const { file, ...images } = await createFile({ ...options, format });
      return [...missing(images), ...(await send(await shareData(file)))];
    });

  const copy = () => {
    setStatus([]);
    setFailure('');
    copyFormatted().then(
      (images) => {
        setStatus([s.copied, ...(images > 0 ? [s.missingImages(images)] : [])]);
      },
      () => {
        setFailure(t.copyFailed);
      },
    );
  };

  return (
    <form className="form" onSubmit={submit}>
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
            setReady(null);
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
                  setReady(null);
                }}
              />
              <span>
                {s.formats[value]}
                <small>{s.formatHints[value]}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {format === 'pdf' && (
          <fieldset className="export-pdf">
            <legend className="visually-hidden">PDF</legend>
            <div className="options">
              {(
                [
                  [c.cover, withCover, setWithCover],
                  [c.toc, toc, setToc],
                  [c.pageNumbers, numbers, setNumbers],
                ] as const
              ).map(([label, checked, set]) => (
                <label key={label}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => {
                      set(event.target.checked);
                    }}
                  />
                  {label}
                </label>
              ))}
            </div>
            {numbers && !printsNumbers() && <p className="hint">{c.noPageNumbers}</p>}
            {withCover && (
              <>
                <div className="export-cover">
                  {COVER_FIELDS.map((field) => (
                    <label key={field}>
                      {c.coverFields[field]}
                      <input
                        className="input"
                        autoComplete="off"
                        maxLength={MAX_NAME}
                        value={cover[field]}
                        onChange={(event) => {
                          setCover({ ...cover, [field]: event.target.value });
                        }}
                      />
                    </label>
                  ))}
                </div>
                <p className="hint">{c.coverHint}</p>
              </>
            )}
          </fieldset>
        )}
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
      {failure && <p role="alert">{failure}</p>}
      <div className="dialog-actions">
        {isShareable(format) && (
          <button
            type="button"
            className="button"
            disabled={progress !== null}
            onClick={() => void share()}
          >
            {s.share}
          </button>
        )}
        {/* El mismo botón exporta y cancela: el foco no se pierde. */}
        <button type="submit" className="button button-primary">
          {progress ? s.cancelExport : t.export}
        </button>
      </div>
      <div className="export-more">
        <button
          type="button"
          className="button"
          disabled={progress !== null}
          onClick={() => {
            openDialog({ name: 'link' });
          }}
        >
          {link.linkTitle}
        </button>
        <p className="hint">{link.linkHint}</p>
        <button type="button" className="button" disabled={progress !== null} onClick={copy}>
          {s.copyFormatted}
        </button>
        <p className="hint">{s.copyFormattedHint}</p>
      </div>
    </form>
  );
}
