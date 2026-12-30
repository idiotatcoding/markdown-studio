export const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);

/** `K` pasa a ser `Ctrl+K`, o `Cmd+K` en un Mac. */
export const shortcut = (keys: string): string => `${isMac ? 'Cmd' : 'Ctrl'}+${keys}`;
