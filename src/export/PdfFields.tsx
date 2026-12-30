import { MAX_NAME } from '../documents/model';
import { useClassroomI18n } from '../i18n/classroom';
import { type Cover, COVER_FIELDS } from './cover';
import { printsNumbers } from './pageNumbers';

export interface PdfChoices {
  cover: Cover;
  withCover: boolean;
  toc: boolean;
  numbers: boolean;
}

interface Props {
  options: PdfChoices;
  onChange: (options: PdfChoices) => void;
}

export function PdfFields({ options, onChange }: Props) {
  const c = useClassroomI18n();
  return (
    <fieldset className="export-pdf">
      <legend className="visually-hidden">PDF</legend>
      <div className="options">
        {(
          [
            ['withCover', c.cover],
            ['toc', c.toc],
            ['numbers', c.pageNumbers],
          ] as const
        ).map(([name, label]) => (
          <label key={name}>
            <input
              type="checkbox"
              checked={options[name]}
              onChange={(event) => {
                onChange({ ...options, [name]: event.target.checked });
              }}
            />
            {label}
          </label>
        ))}
      </div>
      {options.numbers && !printsNumbers() && <p className="hint">{c.noPageNumbers}</p>}
      {options.withCover && (
        <>
          <div className="export-cover">
            {COVER_FIELDS.map((field) => (
              <label key={field}>
                {c.coverFields[field]}
                <input
                  className="input"
                  autoComplete="off"
                  maxLength={MAX_NAME}
                  value={options.cover[field]}
                  onChange={(event) => {
                    onChange({ ...options, cover: { ...options.cover, [field]: event.target.value } });
                  }}
                />
              </label>
            ))}
          </div>
          <p className="hint">{c.coverHint}</p>
        </>
      )}
    </fieldset>
  );
}
