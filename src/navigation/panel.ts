import { openDialog } from '../state/dialog';
import { getPreferences, setPreferences } from '../state/preferences';
import { WIDE_LAYOUT } from '../state/useMediaQuery';

/** Con sitio, la chuleta se queda abierta en el panel mientras se escribe. */
export function toggleCheatSheet(): void {
  if (!matchMedia(WIDE_LAYOUT).matches) {
    openDialog({ name: 'cheatSheet' });
    return;
  }
  const { panelOpen, panelTab } = getPreferences();
  setPreferences({ panelOpen: !panelOpen || panelTab !== 'cheatSheet', panelTab: 'cheatSheet' });
}

export function toggleOutline(): void {
  const { panelOpen, panelTab } = getPreferences();
  setPreferences({ panelOpen: !panelOpen || panelTab !== 'outline', panelTab: 'outline' });
}
