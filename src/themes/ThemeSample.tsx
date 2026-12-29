import { useStudioI18n } from '../i18n/studio';
import type { DocumentTheme } from '../types';
import './install';
import { themeStyle } from './variables';

/** Documento corto con todo lo que se puede cambiar en un tema. */
export function ThemeSample({ theme }: { theme: DocumentTheme }) {
  const { preview, sample } = useStudioI18n();
  return (
    <div
      className="theme-sample"
      role="group"
      aria-label={preview}
      style={themeStyle(theme)}
      // Tiene scroll propio: necesita foco para desplazarse con el teclado.
      tabIndex={0}
    >
      {/* Solo es una muestra visual: sus encabezados no forman parte de la ventana. */}
      <div className="md-content" data-design={theme.design} inert>
        <h1>
          <span className="md-title">{sample.title}</span>
        </h1>
        <p>
          {sample.text} <strong>{sample.bold}</strong>, <a href="#muestra">{sample.link}</a>{' '}
          {sample.and} <code>{sample.code}</code>.
        </p>
        <h2>{sample.section}</h2>
        <blockquote>
          <p>{sample.quote}</p>
        </blockquote>
        <div className="md-table">
          <table>
            <thead>
              <tr>
                <th>{sample.column} 1</th>
                <th>{sample.column} 2</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{sample.value}</td>
                <td>{sample.value}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="md-code">
          <pre>
            <code>
              <span className="tok-comment">{sample.comment}</span>
              {'\n'}
              <span className="tok-keyword">const</span>{' '}
              <span className="tok-definition">total</span> ={' '}
              <span className="tok-number">42</span>;
            </code>
          </pre>
        </div>
      </div>
    </div>
  );
}
