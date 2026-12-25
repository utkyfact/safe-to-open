// Text from a repo is hostile input: it may carry terminal escapes or invisible characters.

const UNSAFE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\u{115F}\u{1160}\u{3164}\u{FFA0}]/gu;
const code = (ch) => `<U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}>`;

/** One line, every control or invisible character shown as a code. */
export function visible(text, max = Infinity) {
  const s = String(text).replace(UNSAFE, code);
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

/** Like visible(), but keeps line breaks and tabs. */
export function visibleBlock(text) {
  return String(text)
    .replace(/\r\n/g, '\n')
    .replace(UNSAFE, (ch) => (ch === '\n' || ch === '\t' ? ch : code(ch)));
}

/** Counts invisible characters that have no ordinary reason to be there. */
export function countHidden(text) {
  const s = String(text)
    .replace(/^\u{FEFF}/u, '')
    // Flags such as Scotland's, and joined emoji
    .replace(/\u{1F3F4}[\u{E0020}-\u{E007F}]+/gu, '')
    .replace(/(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{FE0F}])\u{200D}/gu, '')
    // Joiners are part of normal spelling in these scripts
    .replace(/(?<=[\p{Script=Arabic}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Malayalam}\p{Script=Sinhala}\p{M}])[\u{200C}\u{200D}]/gu, '');
  return (s.match(/[\u{200B}-\u{200D}\u{2060}-\u{2064}\u{202A}-\u{202E}\u{2066}-\u{2069}\u{FEFF}\u{E0000}-\u{E007F}\u{3164}\u{115F}\u{1160}]/gu) ?? []).length;
}

/** JSON with comments and trailing commas, as VS Code accepts it. */
export function parseJsonc(text) {
  const src = text.replace(/^\u{FEFF}/u, '');
  const token = /"(?:\\.|[^"\\])*"|\/\/[^\n\r]*|\/\*[\s\S]*?\*\//g;
  const noComments = src.replace(token, (m) => (m[0] === '"' ? m : ' '));
  const clean = noComments.replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g, (m) => (m === ',' ? '' : m));
  return JSON.parse(clean);
}
