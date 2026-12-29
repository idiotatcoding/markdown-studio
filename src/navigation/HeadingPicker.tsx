import { useMemo } from 'react';
import { useNavigationI18n } from '../i18n/navigation';
import { goToHeading, useHeadings } from './headings';
import { Picker } from './Picker';

export default function HeadingPicker() {
  const n = useNavigationI18n();
  const { headings, failed } = useHeadings();
  const options = useMemo(() => {
    const top = Math.min(...(headings ?? []).map(({ level }) => level));
    return headings?.map((heading) => ({
      label: heading.text,
      depth: heading.level - top,
      run: () => {
        goToHeading(heading);
      },
    }));
  }, [headings]);
  if (failed) return <p role="alert">{n.headingsFailed}</p>;
  return (
    <Picker
      label={n.searchHeadings}
      options={options ?? null}
      empty={n.noHeadings}
      noMatch={n.noHeadingsMatch}
    />
  );
}
