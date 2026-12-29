import { createDocument } from '../documents/actions';
import { filters } from '../documents/filters';
import type { TemplateId } from '../editor/templates';
import { useI18n } from '../i18n';
import { useNavigationI18n } from '../i18n/navigation';
import { Picker } from './Picker';

export default function TemplatePicker() {
  const { templates } = useI18n();
  const n = useNavigationI18n();
  const options = (Object.keys(templates) as TemplateId[]).map((id) => ({
    label: templates[id],
    detail: n.templateDetails[id],
    run: () => void createDocument(id, filters.get().folder ?? ''),
  }));
  return (
    <Picker
      label={n.searchTemplates}
      options={options}
      empty={n.noTemplates}
      noMatch={n.noTemplates}
    />
  );
}
