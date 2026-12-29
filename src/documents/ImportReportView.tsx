import { useI18n } from '../i18n';
import { useVaultI18n } from '../i18n/vault';
import type { ImportReport } from './importFiles';

export default function ImportReportView({ report }: { report: ImportReport }) {
  const t = useI18n();
  const v = useVaultI18n();
  const { imported, renamed, skipped } = report;
  return (
    <>
      <p>{t.imported(imported)}</p>
      {renamed.length > 0 && (
        <>
          <h3>{v.renamedFiles}</h3>
          <ul>
            {renamed.map(([from, to], index) => (
              <li key={index}>{v.savedAs(from, to)}</li>
            ))}
          </ul>
        </>
      )}
      {skipped.length > 0 && (
        <>
          <h3>{v.skippedFiles}</h3>
          <ul>
            {skipped.map(({ name, reason }, index) => (
              <li key={index}>{`${name}: ${v.skipReasons[reason]}`}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
