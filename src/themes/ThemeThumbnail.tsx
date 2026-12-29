import type { DocumentTheme } from '../types';
import './install';
import { themeStyle } from './variables';

/** El principio de un documento, en pequeño y con el tema de verdad. */
export function ThemeThumbnail({ theme }: { theme: DocumentTheme }) {
  return (
    <div className="theme-page" style={themeStyle(theme)} aria-hidden="true" inert>
      <div className="theme-mini">
        <div className="md-content" data-design={theme.design}>
          <h1>Aa</h1>
          <h2>Aa Bb</h2>
          <p>Aa Bb Cc</p>
        </div>
      </div>
    </div>
  );
}
