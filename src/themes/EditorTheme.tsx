import { useEffect, useMemo } from 'react';
import { isDark } from './color';
import './install';
import { useDocumentTheme, useVariables } from './useDocumentTheme';
import { editorVariables } from './variables';

interface Props {
  /** Avisa de si el papel es oscuro: un tema propio puede serlo con la aplicación en claro. */
  onDark: (dark: boolean) => void;
}

/** Lleva a la zona de escritura el papel, la tinta y la letra del tema del documento. */
export default function EditorTheme({ onDark }: Props) {
  const { theme, waiting } = useDocumentTheme();
  const dark = isDark(theme.colors.background);
  const variables = useMemo(() => (waiting ? {} : editorVariables(theme)), [theme, waiting]);
  useVariables(() => document.querySelector('.pane-editor'), variables);
  useEffect(() => {
    if (!waiting) onDark(dark);
  }, [dark, waiting, onDark]);
  return null;
}
