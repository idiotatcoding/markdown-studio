import { useMemo } from 'react';
import { useVaultI18n } from '../i18n/vault';
import { collapse, diffLines } from './diff';

const SHOWN_LINES = 1000;
const SIGN = { same: ' ', added: '+', removed: '-' };

/** Diferencias por líneas entre dos textos. */
export function DiffView({ from, to }: { from: string; to: string }) {
  const v = useVaultI18n();
  const lines = useMemo(() => collapse(diffLines(from, to)), [from, to]);
  if (from === to) return <p>{v.noDifferences}</p>;
  return (
    <div className="diff" role="region" aria-label={v.differences} tabIndex={0}>
      {lines.slice(0, SHOWN_LINES).map((line, index) => {
        if (typeof line === 'number') {
          return (
            <p key={index} className="diff-skipped">
              {v.skippedLines(line)}
            </p>
          );
        }
        const Tag = { same: 'span', added: 'ins', removed: 'del' }[line.kind] as 'ins';
        return (
          <Tag key={index} className="diff-line">
            {`${SIGN[line.kind]} ${line.text}`}
          </Tag>
        );
      })}
      {lines.length > SHOWN_LINES && <p>{v.skippedLines(lines.length - SHOWN_LINES)}</p>}
    </div>
  );
}
