import type { Locale } from '../types';

/** Textos de la edición de tablas, que se descargan con ella. */
const es = {
  label: 'Tabla',
  addRow: 'Añadir fila',
  removeRow: 'Quitar fila',
  addBefore: 'Columna antes',
  addAfter: 'Columna después',
  removeColumn: 'Quitar columna',
  left: 'Izquierda',
  center: 'Centro',
  right: 'Derecha',
};

export type TableDictionary = typeof es;

const en: TableDictionary = {
  label: 'Table',
  addRow: 'Add row',
  removeRow: 'Remove row',
  addBefore: 'Column before',
  addAfter: 'Column after',
  removeColumn: 'Remove column',
  left: 'Left',
  center: 'Center',
  right: 'Right',
};

export const tableDictionaries: Record<Locale, TableDictionary> = { es, en };
