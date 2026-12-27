/**
 * Arabic copied from a PDF often arrives damaged: letters stored as ready-made joined shapes, brackets turned around.
 * Both can be repaired without guessing. The order of the words, or a letter the file does not give, cannot.
 */

const ARABIC = /\p{Script=Arabic}/u;
/** "ﳌ" is only a drawing of "لم". Signs that stand for whole words, such as "ﷲ", are left as they are. */
const SHAPES = /[\uFB50-\uFBB1\uFBD3-\uFD3D\uFD50-\uFDC7\uFE70-\uFEFC]/g;
const MIRROR: Record<string, string> = { '(': ')', ')': '(', '[': ']', ']': '[', '«': '»', '»': '«' };

const toLetters = (text: string): string =>
  // A vowel sign alone is drawn over a space or a stroke, which is not part of the text.
  text.replace(SHAPES, (shape) => shape.normalize('NFKC').replace(/^[ \u0640](?=\p{M})/u, ''));

const flip = (text: string): string => text.replace(/[()[\]«»]/g, (bracket) => MIRROR[bracket]!);

function isBalanced(text: string): boolean {
  const open: string[] = [];
  for (const bracket of text.match(/[()[\]«»]/g) ?? []) {
    if ('([«'.includes(bracket)) open.push(bracket);
    else if (open.pop() !== MIRROR[bracket]) return false;
  }
  return open.length === 0;
}

/** Turn the brackets only when this is what makes them match: "1) …" and healthy texts stay as they are. */
const turn = (text: string): string =>
  ARABIC.test(text) && !isBalanced(text) && isBalanced(flip(text)) ? flip(text) : text;

/** The repaired text, and whether its words are probably out of order too. */
export function mendArabic(text: string): { text: string; isShuffled: boolean } {
  if (!ARABIC.test(text)) return { text, isShuffled: false };
  const letters = toLetters(text);
  const mended = turn(letters).split('\n').map(turn).join('\n');
  const isShuffled =
    mended !== letters ||
    mended
      .split('\n')
      .some((line) => ARABIC.test(line) && (/^\s*[.،؛:]\s/.test(line) || /\s[-–•]\s*[.،؛:]?\s*$/.test(line)));
  return { text: mended, isShuffled };
}

/** The user's own words inside a French or English sentence: Arabic must not carry away the signs around it. */
export const own = (text: string): string => (ARABIC.test(text) ? `\u2068${text}\u2069` : text);
