import { version } from '../../package.json';
import { useI18n } from '../i18n';
import { Dialog } from '../ui/Dialog';
import { LocaleSelect, ThemeSelect } from './PreferenceSelects';

export type DialogName = 'settings' | 'accessibility' | 'about';

function SettingsContent() {
  const t = useI18n();
  return (
    <div className="fields">
      <label htmlFor="settings-theme">{t.appTheme}</label>
      <ThemeSelect id="settings-theme" />
      <label htmlFor="settings-locale">{t.language}</label>
      <LocaleSelect id="settings-locale" />
    </div>
  );
}

function AccessibilityContent() {
  const t = useI18n();
  return (
    <>
      <h3>{t.a11yKeyboard}</h3>
      <ul>
        <li>{t.a11yTab}</li>
        <li>{t.a11yToolbar}</li>
        <li>{t.a11ySlash}</li>
        <li>{t.a11yArrows}</li>
        <li>{t.a11yEscape}</li>
      </ul>
      <h3>{t.a11yDisplay}</h3>
      <ul>
        <li>{t.a11yMotion}</li>
        <li>{t.a11yTheme}</li>
      </ul>
    </>
  );
}

function AboutContent() {
  const t = useI18n();
  return (
    <>
      <p>{t.aboutVersion(version)}</p>
      <p>{t.aboutPrivacy}</p>
      <p>{t.aboutLicense}</p>
    </>
  );
}

const CONTENT = {
  settings: SettingsContent,
  accessibility: AccessibilityContent,
  about: AboutContent,
};

export function AppDialog({ name, onClose }: { name: DialogName; onClose: () => void }) {
  const t = useI18n();
  const Content = CONTENT[name];
  return (
    <Dialog title={t[name]} onClose={onClose}>
      <Content />
    </Dialog>
  );
}
