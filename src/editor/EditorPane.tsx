import { useEffect } from 'react';
import { useI18n } from '../i18n';
import { getDraftText, setDraftText, useDraftText } from '../state/draft';
import { usePreferences } from '../state/preferences';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { ErrorNotice } from '../ui/ErrorNotice';
import { setEditorFailed } from './activeEditor';
import { EDITOR_HELP_ID, MarkdownEditor } from './MarkdownEditor';

/** Editor de emergencia: escribe en el mismo borrador, así que no se pierde texto. */
function EditorFallback({ onRetry }: { onRetry: () => void }) {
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
  const { locale, focusMode, typewriterMode } = usePreferences();
  // Se oculta sin desmontar para conservar cursor, scroll e historial.
  return (
    <section className="pane pane-editor" aria-label={t.viewEditor} hidden={hidden}>
      <p id={EDITOR_HELP_ID} hidden>
        {t.a11yTab}
      </p>
      <ErrorBoundary fallback={(retry) => <EditorFallback onRetry={retry} />}>
        <MarkdownEditor
          getInitialText={getDraftText}
          onChange={setDraftText}
          locale={locale}
          dark={dark}
          focus={focusMode}
          typewriter={typewriterMode}
        />
      </ErrorBoundary>
    </section>
  );
}
