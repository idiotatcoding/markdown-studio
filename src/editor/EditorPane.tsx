import { useEffect, useState } from 'react';
import { session, useReadOnly } from '../documents/session';
import { useI18n } from '../i18n';
import { getDraftText, setDraftSource, setDraftText, useDraftText } from '../state/draft';
import { usePreferences } from '../state/preferences';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { ErrorNotice } from '../ui/ErrorNotice';
import { lazyComponent } from '../ui/lazy';
import { setEditorFailed } from './activeEditor';
import { useFormatted } from './formatted/mode';
import { EDITOR_HELP_ID, MarkdownEditor } from './MarkdownEditor';

const EditorTheme = lazyComponent(() => import('../themes/EditorTheme'));

/** Editor de emergencia: escribe en el mismo borrador, así que no se pierde texto. */
function EditorFallback({ readOnly, onRetry }: { readOnly: boolean; onRetry: () => void }) {
  const t = useI18n();
  useEffect(() => {
    setEditorFailed(true);
    return () => {
      setEditorFailed(false);
    };
  }, []);
  return (
    <div className="editor-fallback">
      <ErrorNotice message={t.errorEditor} onRetry={onRetry} />
      <textarea
        aria-label={t.editorLabel}
        readOnly={readOnly}
        value={useDraftText()}
        onChange={(event) => {
          setDraftText(event.target.value);
        }}
      />
    </div>
  );
}

export function EditorPane({ dark, hidden }: { dark: boolean; hidden: boolean }) {
  const t = useI18n();
  const { locale, focusMode, typewriterMode, spellcheck, textSize, formatted } = usePreferences();
  const formatting = useFormatted(formatted);
  const { epoch, selection } = session.use();
  const readOnly = useReadOnly();
  const [darkPaper, setDarkPaper] = useState<boolean | null>(null);
  // Se oculta sin desmontar para conservar cursor, scroll e historial.
  return (
    <section className="pane pane-editor" aria-label={t.viewEditor} hidden={hidden}>
      <p id={EDITOR_HELP_ID} hidden>
        {t.a11yTab}
      </p>
      {/* Sin él se escribe con el aspecto del tema por defecto. */}
      <ErrorBoundary fallback={() => null}>
        <EditorTheme onDark={setDarkPaper} />
      </ErrorBoundary>
      <ErrorBoundary fallback={(retry) => <EditorFallback readOnly={readOnly} onRetry={retry} />}>
        <MarkdownEditor
          key={epoch}
          selection={selection}
          readOnly={readOnly}
          getInitialText={getDraftText}
          onChange={setDraftSource}
          locale={locale}
          dark={darkPaper ?? dark}
          focus={focusMode}
          typewriter={typewriterMode}
          spellcheck={spellcheck}
          textSize={textSize}
          formatted={formatting}
        />
      </ErrorBoundary>
    </section>
  );
}
