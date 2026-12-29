import { CircleAlert, CircleCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { saveState } from '../documents/session';
import { useI18n } from '../i18n';
import { usePreferences } from '../state/preferences';
import { MINUTE, timeAgo } from '../state/timeAgo';
import { ICON } from '../ui/icon';

export function SaveStatus() {
  const t = useI18n();
  const { locale } = usePreferences();
  const state = saveState.use();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, MINUTE / 2);
    return () => {
      clearInterval(timer);
    };
  }, []);

  const saved = state.kind === 'saved';
  const Icon = saved ? CircleCheck : CircleAlert;
  const text = {
    memory: t.statusMemory,
    saved: t.statusSaved,
    'read-only': t.statusReadOnly,
    error: t.statusError,
  }[state.kind];
  return (
    <div className={saved ? 'save-state' : 'save-state save-state-unsaved'}>
      <Icon {...ICON.chip} />
      {/* La hora queda fuera de la región: si no, se anunciaría cada minuto. */}
      <p aria-live="polite">{text}</p>
      {saved && <span>{timeAgo(state.at, now, locale) ?? t.justNow}</span>}
    </div>
  );
}
