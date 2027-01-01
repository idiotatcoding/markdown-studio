import { useReadOnly } from '../documents/session';
import { useNavigationI18n } from '../i18n/navigation';
import { lazyComponent } from '../ui/lazy';
import { propertiesOpen } from './propertiesPanel';

const PropertiesEditor = lazyComponent(() => import('./PropertiesEditor'));

/** Panel plegado. El lector de YAML se descarga al desplegarlo. */
export default function Properties({ yaml }: { yaml: string }) {
  const n = useNavigationI18n();
  const open = propertiesOpen.use();
  const readOnly = useReadOnly();
  return (
    <details
      className="properties"
      open={open}
      onToggle={(event) => {
        propertiesOpen.set(event.currentTarget.open);
      }}
    >
      <summary>{n.properties}</summary>
      {open && <PropertiesEditor yaml={yaml} readOnly={readOnly} />}
    </details>
  );
}
