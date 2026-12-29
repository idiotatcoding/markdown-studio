import type { ComponentProps, ReactNode } from 'react';

type Props = Omit<ComponentProps<'button'>, 'aria-label' | 'title' | 'type'> & {
  label: string;
  /** Atajo de teclado, que se muestra junto al nombre. */
  keys?: string | undefined;
  children: ReactNode;
};

export function IconButton({ label, keys, className = '', ...rest }: Props) {
  return (
    <button
      type="button"
      className={`icon-button ${className}`}
      aria-label={label}
      title={keys ? `${label} (${keys})` : label}
      {...rest}
    />
  );
}
