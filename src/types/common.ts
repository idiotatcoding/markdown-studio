/** Milisegundos desde la época Unix. */
export type Timestamp = number;

/** SHA-256 en hexadecimal con prefijo. */
export type Sha256 = `sha256:${string}`;

export type Locale = 'es' | 'en';
export type AppTheme = 'light' | 'dark' | 'system';
export type ViewMode = 'editor' | 'preview' | 'split';

/** `modified` y `created`, lo más reciente primero. */
export type ListOrder = 'modified' | 'created' | 'name';
