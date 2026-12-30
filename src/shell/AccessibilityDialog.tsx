import { useI18n } from '../i18n';
import { useVaultI18n } from '../i18n/vault';
import { shortcut } from '../ui/keys';

export default function AccessibilityDialog() {
  const t = useI18n();
  const v = useVaultI18n();
  return (
    <>
      <h3>{v.a11yKeyboard}</h3>
      <ul>
        <li>{t.a11yTab}</li>
        <li>{v.a11yToolbar}</li>
        <li>{v.a11ySlash}</li>
        <li>{v.a11yArrows}</li>
        <li>{v.a11yMenu}</li>
        <li>{v.a11yShortcuts(shortcut)}</li>
        <li>{v.a11yViews(shortcut)}</li>
        <li>{v.a11yLinks(shortcut)}</li>
        <li>{v.a11yEscape}</li>
      </ul>
      <h3>{v.a11yDisplay}</h3>
      <ul>
        <li>{v.a11yMotion}</li>
        <li>{v.a11yTheme}</li>
        <li>{v.a11yZoom}</li>
      </ul>
    </>
  );
}
