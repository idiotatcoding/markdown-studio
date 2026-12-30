import { usePreferences } from '../state/preferences';
import type { Locale } from '../types';

/** Textos de la paleta, el índice, los enlaces y las propiedades, que se descargan al usarlos. */
const es = {
  searchCommands: 'Buscar un comando',
  searchDocuments: 'Buscar por nombre o carpeta',
  searchHeadings: 'Buscar un encabezado',
  searchTemplates: 'Buscar una plantilla',
  noCommands: 'Ningún comando coincide.',
  noDocuments: 'Ningún documento coincide.',
  noHeadings: 'Este documento no tiene encabezados.',
  noHeadingsMatch: 'Ningún encabezado coincide.',
  noTemplates: 'Ninguna plantilla coincide.',
  templateDetails: {
    guide: 'Todo lo que admite el editor',
    study: 'Ideas clave, conceptos y preguntas de repaso',
    assignment: 'Con portada: introducción, desarrollo y bibliografía',
    lab: 'Con portada: objetivo, pasos, resultados y conclusiones',
    slides: 'Una diapositiva entre cada par de separadores',
    report: 'Resumen, resultados y recomendaciones',
    project: 'Objetivos, fases, tareas y riesgos',
    week: 'Prioridades, días y repaso',
    meeting: 'Temas, decisiones y tareas',
    resume: 'Perfil, experiencia y formación',
    decision: 'Contexto, opciones y consecuencias',
    bug: 'Pasos, resultado esperado y entorno',
    changelog: 'Qué cambia en cada versión',
    readme: 'Presentación de un proyecto de software',
    blog: 'Con las propiedades que pide Astro',
  },
  resultCount: (shown: number, total: number) =>
    shown < total
      ? `Se muestran ${shown} de ${total}. Escribe para acotar.`
      : total === 1
        ? '1 resultado'
        : `${total} resultados`,
  headingsFailed: 'No se ha podido leer el índice.',
  backlinksFailed: 'No se han podido leer los enlaces.',
  noBacklinks: 'Ningún otro documento enlaza a este.',
  loading: 'Leyendo',

  missingLink: 'Este documento no existe todavía',
  create: 'Crear',
  linkMissing: (target: string) => `«${target}» no existe. Puedes crearlo ahora.`,

  newFrom: (kind: string) => `Nuevo: ${kind}`,
  viewAs: (view: string) => `Vista: ${view}`,
  toggleView: 'Alternar editor y vista previa',
  themeAs: (theme: string) => `Tema de la aplicación: ${theme}`,
  otherLanguage: 'Language: English',
  saveNow: 'Guardar ahora',
  findInDocument: 'Buscar en el documento',
  followLink: 'Abrir el enlace del cursor',
  noLinkHere: 'El cursor no está en un enlace a otro documento.',
  linksUpdated: (docs: number) =>
    docs === 1
      ? 'Se han actualizado los enlaces de 1 documento.'
      : `Se han actualizado los enlaces de ${docs} documentos.`,
  linksLeft: (links: number) =>
    links === 1
      ? '1 enlace se queda sin destino: ese nombre no se puede escribir en un enlace.'
      : `${links} enlaces se quedan sin destino: ese nombre no se puede escribir en un enlace.`,
  linksFailed: 'No se han podido actualizar los enlaces. Revisa los que llevaban al nombre anterior.',
  syncNow: 'Sincronizar con Drive ahora',

  showPanel: 'Mostrar índice y enlaces',
  hidePanel: 'Ocultar índice y enlaces',

  properties: 'Propiedades',
  addProperties: 'Añadir propiedades',
  editRaw: 'Editar en crudo',
  backToForm: 'Volver al formulario',
  rawLabel: 'Propiedades en YAML',
  apply: 'Aplicar',
  listHint: 'Lista. Separa los elementos con comas.',
  onlyRaw: 'Edítalo en crudo.',
  propertyName: 'Nombre',
  propertyValue: 'Valor',
  addProperty: 'Añadir',
  remove: 'Quitar',
  removeProperty: (key: string) => `Quitar ${key}`,
  invalidYaml: (line: number | null) =>
    line === null ? 'El YAML no es válido.' : `El YAML no es válido. Revisa la línea ${line}.`,
  notProperties: 'Escribe una propiedad por línea, con la forma nombre: valor.',
  invalidName: 'El nombre solo puede tener letras sin tilde, números, guiones y guiones bajos.',
  repeatedName: 'Ya hay una propiedad con ese nombre.',
  cannotEdit: 'No se ha podido cambiar desde el formulario. Edítalo en crudo.',
};

export type NavigationDictionary = typeof es;

const en: NavigationDictionary = {
  searchCommands: 'Search for a command',
  searchDocuments: 'Search by name or folder',
  searchHeadings: 'Search for a heading',
  searchTemplates: 'Search for a template',
  noCommands: 'No command matches.',
  noDocuments: 'No document matches.',
  noHeadings: 'This document has no headings.',
  noHeadingsMatch: 'No heading matches.',
  noTemplates: 'No template matches.',
  templateDetails: {
    guide: 'Everything the editor supports',
    study: 'Key ideas, concepts and review questions',
    assignment: 'With a cover: introduction, body and references',
    lab: 'With a cover: goal, steps, results and conclusions',
    slides: 'One slide between each pair of rules',
    report: 'Summary, results and recommendations',
    project: 'Goals, phases, tasks and risks',
    week: 'Priorities, days and review',
    meeting: 'Topics, decisions and action items',
    resume: 'Profile, experience and education',
    decision: 'Context, options and consequences',
    bug: 'Steps, expected result and environment',
    changelog: 'What changes in each version',
    readme: 'Introduction to a software project',
    blog: 'With the properties Astro asks for',
  },
  resultCount: (shown, total) =>
    shown < total
      ? `Showing ${shown} of ${total}. Type to narrow down.`
      : total === 1
        ? '1 result'
        : `${total} results`,
  headingsFailed: 'The outline could not be read.',
  backlinksFailed: 'The links could not be read.',
  noBacklinks: 'No other document links to this one.',
  loading: 'Reading',

  missingLink: 'This document does not exist yet',
  create: 'Create',
  linkMissing: (target) => `“${target}” does not exist. You can create it now.`,

  newFrom: (kind) => `New: ${kind}`,
  viewAs: (view) => `View: ${view}`,
  toggleView: 'Switch between editor and preview',
  themeAs: (theme) => `App theme: ${theme}`,
  otherLanguage: 'Idioma: español',
  saveNow: 'Save now',
  findInDocument: 'Find in document',
  followLink: 'Open the link at the cursor',
  noLinkHere: 'The cursor is not on a link to another document.',
  linksUpdated: (docs) =>
    docs === 1 ? 'Links updated in 1 document.' : `Links updated in ${docs} documents.`,
  linksLeft: (links) =>
    links === 1
      ? '1 link no longer leads anywhere: that name cannot be written in a link.'
      : `${links} links no longer lead anywhere: that name cannot be written in a link.`,
  linksFailed: 'The links could not be updated. Check the ones that used the previous name.',
  syncNow: 'Sync with Drive now',

  showPanel: 'Show outline and links',
  hidePanel: 'Hide outline and links',

  properties: 'Properties',
  addProperties: 'Add properties',
  editRaw: 'Edit as text',
  backToForm: 'Back to the form',
  rawLabel: 'Properties as YAML',
  apply: 'Apply',
  listHint: 'List. Separate items with commas.',
  onlyRaw: 'Edit it as text.',
  propertyName: 'Name',
  propertyValue: 'Value',
  addProperty: 'Add',
  remove: 'Remove',
  removeProperty: (key) => `Remove ${key}`,
  invalidYaml: (line) =>
    line === null ? 'The YAML is not valid.' : `The YAML is not valid. Check line ${line}.`,
  notProperties: 'Write one property per line, as name: value.',
  invalidName: 'The name can only have unaccented letters, numbers, hyphens and underscores.',
  repeatedName: 'There is already a property with that name.',
  cannotEdit: 'It could not be changed from the form. Edit it as text.',
};

export const navigationDictionaries: Record<Locale, NavigationDictionary> = { es, en };

export const useNavigationI18n = (): NavigationDictionary =>
  navigationDictionaries[usePreferences().locale];
