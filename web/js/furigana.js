// Furigana notation used in the data: {漢字|かんじ}
const RE = /\{([^|}]+)\|([^}]+)\}/g;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const toPlain = (s) => s.replace(RE, '$1');
export const toKana = (s) => s.replace(RE, '$2');
export const toRuby = (s) => esc(s).replace(RE, '<ruby>$1<rt>$2</rt></ruby>');
// for my own text that already contains HTML (<b>…</b>)
export const toRubyRaw = (s) => s.replace(RE, '<ruby>$1<rt>$2</rt></ruby>');
