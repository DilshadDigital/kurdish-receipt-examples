// Runs inside the page. Reports what a reader sees, left to right, where each string was written.
export function visualOrder(expected) {
  const chars = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (let i = 0; i < node.data.length; i++) chars.push({ node, i, char: node.data[i] });
  }
  const text = chars.map((c) => c.char).join('');
  // "50" must not match inside "50M"; the end of a text node also ends a word.
  const continues = (a, b) => chars[a] && chars[b] && chars[a].node === chars[b].node && /[A-Za-z0-9]{2}/.test(text[a] + text[b]);

  return expected.map((string) => {
    const seen = [];
    for (let at = text.indexOf(string); at >= 0; at = text.indexOf(string, at + 1)) {
      const end = at + string.length;
      if (continues(at - 1, at) || continues(end - 1, end)) continue;
      const boxes = chars.slice(at, end).filter((c) => c.char.trim()).map(({ node, i, char }) => {
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const { left, top } = range.getBoundingClientRect();
        return { char, left, top };
      });
      boxes.sort((a, b) => (Math.abs(a.top - b.top) > 4 ? a.top - b.top : a.left - b.left));
      seen.push(boxes.map((b) => b.char).join(''));
    }
    return { string, seen };
  });
}

// Strings that are absent, or that appear in a different order than they were written.
export const wrong = (results) => results.filter(({ string, seen }) =>
  !seen.length || seen.some((s) => s !== string.replaceAll(' ', '')));
