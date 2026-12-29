import './document.css';
import { DESIGN_CSS } from './designs';
import { installFonts } from './fonts';

/**
 * Deja listos en la página las estructuras y las fuentes de los temas. Las hojas entran como texto
 * porque la exportación necesita el mismo: así no van dos veces en el bundle.
 */
const style = document.createElement('style');
style.textContent = Object.values(DESIGN_CSS).join('\n');
document.head.append(style);
installFonts();
