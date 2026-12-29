import { type ComponentProps, useMemo } from 'react';
import { type SafeProfile, sanitizers } from './sanitize';

type Props = Omit<ComponentProps<'div'>, 'children' | 'dangerouslySetInnerHTML'> & {
  unsafeHtml: string;
  profile: SafeProfile;
  as?: 'div' | 'span';
};

/** Único lugar que inserta HTML. Lo sanea siempre, con el perfil de su procedencia. */
export function SafeHtml({ unsafeHtml, profile, as: Tag = 'div', ...rest }: Props) {
  const html = useMemo(
    () => ({ __html: sanitizers[profile](unsafeHtml) }),
    [unsafeHtml, profile],
  );
  return <Tag {...rest} dangerouslySetInnerHTML={html} />;
}
