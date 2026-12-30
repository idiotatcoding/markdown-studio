import { useMemo } from 'react';
import { Diagram } from '../../preview/widgets';
import { useDocumentTheme } from '../../themes/useDocumentTheme';
import { diagramColors } from '../../themes/variables';

/** Un diagrama con los colores del tema del documento. */
export function ThemedDiagram({ source }: { source: string }) {
  const { theme } = useDocumentTheme();
  const colors = useMemo(() => diagramColors(theme), [theme]);
  // La línea solo sirve para recordar el último dibujo en la vista previa.
  return <Diagram source={source} line={-1} colors={colors} />;
}
