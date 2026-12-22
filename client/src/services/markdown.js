// Splits a reply into plain-text and fenced-code segments.
// Pure and framework-free so it can be unit tested directly.
//
// Deliberately not a Markdown renderer: no HTML is produced, ever. The caller
// renders each segment as React elements.

const FENCE = /```([a-zA-Z0-9+#._-]*)[ \t]*\r?\n?([\s\S]*?)```/g;

export function splitSegments(content) {
  const text = String(content === null || content === undefined ? "" : content);
  const segments = [];
  let lastIndex = 0;
  let match = FENCE.exec(text);

  while (match) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", value: text.slice(lastIndex, match.index) });
    }
    segments.push({
      type: "code",
      lang: (match[1] || "").trim().toLowerCase(),
      value: match[2].replace(/\r\n/g, "\n").replace(/\n$/, ""),
    });
    lastIndex = FENCE.lastIndex;
    match = FENCE.exec(text);
  }

  if (lastIndex < text.length) {
    segments.push({ type: "text", value: text.slice(lastIndex) });
  }

  return segments;
}

// `inline code` inside a text segment.
export function splitInline(text) {
  return String(text === null || text === undefined ? "" : text).split(/(`[^`\n]+`)/g);
}
