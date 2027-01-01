import { useReviewI18n } from '../i18n/review';
import type { FoundDecks } from './useDecks';

/** Lo que se dice mientras se buscan las tarjetas, o si no hay ninguna. */
export function NoDecks({ found }: { found: FoundDecks }) {
  const r = useReviewI18n();
  if (found === null) return <p role="status">{`${r.searching}...`}</p>;
  if (found === 'failed') return <p role="alert">{r.todayFailed}</p>;
  return (
    <>
      <p>{r.noCards}</p>
      <p>
        <code>{r.example}</code>
      </p>
    </>
  );
}
