const base = { strokeWidth: 1.75, 'aria-hidden': true } as const;

/** Tamaños de icono de la especificación. Todos son decorativos: el nombre va en el control. */
export const ICON = {
  chip: { ...base, size: 14 },
  button: { ...base, size: 16 },
  header: { ...base, size: 18 },
  modal: { ...base, size: 20 },
} as const;
