import { version } from '../../package.json';
import { useVaultI18n } from '../i18n/vault';

export default function AboutDialog() {
  const v = useVaultI18n();
  return (
    <>
      <p>{v.aboutVersion(version)}</p>
      <p>{v.aboutPrivacy}</p>
      <p>{v.aboutLicense}</p>
    </>
  );
}
