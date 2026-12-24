// Size of the store name in the header. The name comes from Admin -> Settings
// and can be long, so the letters adapt to the space there is.

/** Approximate width of a letter in bold Inter, the font of the store, in em. */
function letterWidth(letter: string): number {
  if (/[\s.,:;'’|!ijlI]/.test(letter)) return 0.29;
  if (/[frt1()-]/.test(letter)) return 0.42;
  if (/[mwMW&@%жшщюыЖШЩЮ\u2e80-\u9fff\uac00-\ud7af]/.test(letter)) return 1;
  if (/\p{Lu}/u.test(letter)) return 0.75;
  return 0.63;
}

const lineWidth = (words: string[]) =>
  Array.from(words.join(" ")).reduce((width, letter) => width + letterWidth(letter), 0);

/**
 * CSS font size that keeps the name on one line. A name that would be smaller
 * than 18px there gets two lines. The parent needs `container-type: inline-size`
 * (it makes `cqw` a percentage of its width), and `--max-size` is the upper limit.
 */
export function storeNameFontSize(name: string): string {
  const words = name.trim().split(/\s+/);
  const oneLine = lineWidth(words);
  // The longer half when the name is split at the best place.
  const twoLines = Math.min(...words.map((_, i) => Math.max(lineWidth(words.slice(0, i)), lineWidth(words.slice(i)))));
  const fit = (width: number) => `${(100 / width).toFixed(2)}cqw`;
  return `clamp(15px, max(${fit(oneLine)}, min(${fit(twoLines)}, 18px)), var(--max-size))`;
}
