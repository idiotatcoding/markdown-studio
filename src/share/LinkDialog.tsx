import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { encode } from 'uqr';
import { DEFAULT_THEME } from '../documents/model';
import { session } from '../documents/session';
import { useI18n } from '../i18n';
import { useShareI18n } from '../i18n/share';
import { openDialog } from '../state/dialog';
import { getDraftText } from '../state/draft';
import { usePreferences } from '../state/preferences';
import { currentThemeId, PRESET_NAMES } from '../themes/library';
import { createLink, LONG_LINK, MAX_LINK } from './link';
import './share.css';

/** Con más, los cuadros son tan pequeños que un móvil no los distingue en un proyector. */
const MAX_QR = 1200;
/** Lo que pide la norma para que se distinga del fondo. */
const QUIET_ZONE = 4;

function QrCode({ link }: { link: string }) {
  const s = useShareI18n();
  const box = useRef<HTMLDivElement>(null);
  const { path, size } = useMemo(() => {
    const { data, size } = encode(link, { ecc: 'L', border: QUIET_ZONE });
    // Un solo trazo por fila de cuadros seguidos: entre rectángulos sueltos se verían rayas.
    const path = data.flatMap((row, y) =>
      row.flatMap((on, x) => {
        if (!on || row[x - 1]) return [];
        const end = row.indexOf(false, x);
        return [`M${x} ${y}h${(end < 0 ? row.length : end) - x}v1H${x}z`];
      }),
    );
    return { path: path.join(''), size };
  }, [link]);
  return (
    <div className="link-qr">
      <div ref={box} className="link-code">
        <svg role="img" aria-label={s.qr} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges">
          <path d={path} />
        </svg>
      </div>
      <div>
        <p>{s.qrHint}</p>
        {/* En un iPhone no se puede. */}
        {document.fullscreenEnabled && (
          <button
            type="button"
            className="button"
            onClick={() => void box.current?.requestFullscreen().catch(() => undefined)}
          >
            {s.qrLarge}
          </button>
        )}
      </div>
    </div>
  );
}

export default function LinkDialog() {
  const t = useI18n();
  const s = useShareI18n();
  const id = useId();
  const { locale } = usePreferences();
  const { doc } = session.use();
  /** null mientras se crea; vacío si no se ha podido. */
  const [link, setLink] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const [text] = useState(getDraftText);
  const nombre = doc?.nombre ?? t.untitled;
  const temaId = currentThemeId(doc?.temaId ?? DEFAULT_THEME, []);

  useEffect(() => {
    let current = true;
    createLink({ nombre, contenido: text, temaId }).then(
      (value) => {
        if (current) setLink(value);
      },
      (error: unknown) => {
        if (current) setLink(error instanceof RangeError ? 'x'.repeat(MAX_LINK + 1) : '');
      },
    );
    return () => {
      current = false;
    };
  }, [nombre, text, temaId]);

  if (!text.trim()) return <p>{s.empty}</p>;
  if (link === null) return null;
  if (link === '') return <p role="alert">{s.failed}</p>;
  if (link.length > MAX_LINK) {
    return (
      <>
        <p>{s.tooLong}</p>
        <button
          type="button"
          className="button button-primary"
          onClick={() => {
            openDialog({ name: 'export' });
          }}
        >
          {s.exportFile}
        </button>
      </>
    );
  }

  const images = new Set(text.match(/asset:[\w-]+/g)).size;
  const customTheme = doc !== null && doc.temaId !== temaId && !Object.hasOwn(PRESET_NAMES, doc.temaId);
  const notes = [
    ...(link.length > LONG_LINK ? [s.long(link.length.toLocaleString(locale))] : []),
    ...(images > 0 ? [s.images(images)] : []),
    ...(customTheme ? [s.customTheme] : []),
  ];
  const copy = () => {
    setStatus('');
    field.current?.select();
    navigator.clipboard.writeText(link).then(
      () => {
        setStatus(s.linkCopied);
      },
      () => {
        setStatus(t.copyFailed);
      },
    );
  };
  const { share } = navigator as { share?: Navigator['share'] };

  return (
    <div className="link-share">
      <p>{s.explanation}</p>
      {notes.map((note) => (
        <p key={note} className="link-note">
          {note}
        </p>
      ))}
      <label htmlFor={`${id}-link`}>{s.link}</label>
      <input
        ref={field}
        id={`${id}-link`}
        className="input"
        readOnly
        value={link}
        aria-describedby={`${id}-privacy`}
        onFocus={(event) => {
          event.target.select();
        }}
      />
      <p id={`${id}-privacy`} className="hint">
        {s.privacy}
      </p>
      <div role="status">{status && <p>{status}</p>}</div>
      <div className="dialog-actions">
        {share && (
          <button
            type="button"
            className="button"
            onClick={() => void share.call(navigator, { title: nombre, url: link }).catch(() => undefined)}
          >
            {s.share}
          </button>
        )}
        <button type="button" className="button button-primary" autoFocus onClick={copy}>
          {s.copyLink}
        </button>
      </div>
      {link.length > MAX_QR ? <p className="hint">{s.noQr}</p> : <QrCode link={link} />}
    </div>
  );
}
