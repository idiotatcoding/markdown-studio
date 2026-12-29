import { LanguageSupport, StreamLanguage, type StreamParser } from '@codemirror/language';
import { cpp as cppMode, java as javaMode } from '@codemirror/legacy-modes/mode/clike';
import { rust as rustMode } from '@codemirror/legacy-modes/mode/rust';

/**
 * C++, Rust y Java sin sus gramáticas completas, que ocupan 85 KB gzip y aquí solo servían para
 * colorear (ver languages.config.ts). Estas no distinguen los tipos propios de las variables: se
 * reconocen por la mayúscula inicial, que es la costumbre en los tres.
 */
const TYPE_NAME = /^[A-Z]\w*[a-z]\w*$|^[A-Z]$/;
const RUST_TYPE = /^(?:[iu](?:8|16|32|64|128|size)|f32|f64|bool|char|str)$/;

function withTypes<State>(mode: StreamParser<State>, primitive?: RegExp): LanguageSupport {
  return new LanguageSupport(
    StreamLanguage.define<State>({
      ...mode,
      token: (stream, state) => {
        const style = mode.token(stream, state);
        const word = stream.current();
        const isType = /^(?:variable|def)/.test(style ?? '') && TYPE_NAME.test(word);
        return isType || primitive?.test(word) ? 'typeName' : style;
      },
    }),
  );
}

export const cpp = (): LanguageSupport => withTypes(cppMode);
export const java = (): LanguageSupport => withTypes(javaMode);
export const rust = (): LanguageSupport => withTypes(rustMode, RUST_TYPE);
