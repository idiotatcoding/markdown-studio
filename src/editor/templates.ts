import type { Locale } from '../types';
import { en } from './templatesEn';
import { es } from './templatesEs';

export type TemplateId =
  | 'guide'
  | 'meeting'
  | 'week'
  | 'project'
  | 'study'
  | 'assignment'
  | 'lab'
  | 'slides'
  | 'report'
  | 'resume'
  | 'decision'
  | 'bug'
  | 'changelog'
  | 'readme'
  | 'blog';

export type Templates = Record<TemplateId, () => string>;

const templates: Record<Locale, Templates> = { es, en };

export const templateText = (id: TemplateId, locale: Locale): string => templates[locale][id]();
