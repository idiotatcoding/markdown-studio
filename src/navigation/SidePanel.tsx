import { useMemo } from 'react';
import { useI18n } from '../i18n';
import { useNavigationI18n } from '../i18n/navigation';
import { usePreferences } from '../state/preferences';
import Backlinks from './Backlinks';
import CheatSheet from './CheatSheet';
import { goToHeading, useHeadings } from './headings';
import { type Entry, nest } from './nest';

function Entries({ entries }: { entries: readonly Entry[] }) {
  return (
    <ul className="outline">
      {entries.map(({ heading, children }) => (
        <li key={heading.line}>
          <button
            type="button"
            className="fragment"
            onClick={() => {
              goToHeading(heading);
            }}
          >
            {heading.text || heading.slug}
          </button>
          {children.length > 0 && <Entries entries={children} />}
        </li>
      ))}
    </ul>
  );
}

function Outline() {
  const n = useNavigationI18n();
  const { headings, failed } = useHeadings();
  const entries = useMemo(() => nest(headings ?? []), [headings]);
  if (failed) return <p role="alert">{n.headingsFailed}</p>;
  if (!headings) return <p className="hint">{n.loading}...</p>;
  if (headings.length === 0) return <p className="hint">{n.noHeadings}</p>;
  return <Entries entries={entries} />;
}

export default function SidePanel() {
  const t = useI18n();
  const { panelTab } = usePreferences();
  if (panelTab === 'cheatSheet') {
    return (
      <>
        <h2>{t.cheatSheet}</h2>
        <CheatSheet />
      </>
    );
  }
  return (
    <>
      <section aria-labelledby="panel-outline">
        <h2 id="panel-outline">{t.outline}</h2>
        <Outline />
      </section>
      <section aria-labelledby="panel-backlinks">
        <h2 id="panel-backlinks">{t.backlinks}</h2>
        <Backlinks />
      </section>
    </>
  );
}
