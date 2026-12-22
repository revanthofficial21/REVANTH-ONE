import { useState } from "react";

// Renders a reply as plain text with fenced code blocks pulled out.
// Everything is built as React elements — no dangerouslySetInnerHTML, so a
// model reply can never inject markup or script into the page.

function splitSegments(content) {
  const text = String(content || "");
  const fence = /```([a-zA-Z0-9+#._-]*)[ \t]*\r?\n?([\s\S]*?)```/g;
  const segments = [];
  let lastIndex = 0;
  let match = fence.exec(text);

  while (match) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", value: text.slice(lastIndex, match.index) });
    }
    segments.push({
      type: "code",
      lang: (match[1] || "").trim().toLowerCase(),
      value: match[2].replace(/\r\n/g, "\n").replace(/\n$/, ""),
    });
    lastIndex = fence.lastIndex;
    match = fence.exec(text);
  }

  if (lastIndex < text.length) {
    segments.push({ type: "text", value: text.slice(lastIndex) });
  }

  return segments;
}

// `inline code` inside a normal paragraph.
function renderInline(text, keyPrefix) {
  const parts = String(text).split(/(`[^`\n]+`)/g);

  return parts.map((part, index) => {
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
      return (
        <code className="inline-code" key={keyPrefix + "-c" + index}>
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={keyPrefix + "-t" + index}>{part}</span>;
  });
}

function CodeBlock({ lang, value, onError }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      if (onError) onError(new Error("Could not copy the code: " + err.message));
    }
  }

  return (
    <div className="code-block">
      <div className="code-head">
        <span className="code-lang">{lang || "code"}</span>
        <button type="button" className="code-copy" onClick={copy}>
          {copied ? "Copied" : "Copy code"}
        </button>
      </div>
      <pre>
        <code>{value}</code>
      </pre>
    </div>
  );
}

export default function MessageBody({ content, onError }) {
  const segments = splitSegments(content);

  return (
    <div className="msg-body">
      {segments.map((segment, index) =>
        segment.type === "code" ? (
          <CodeBlock key={"seg" + index} lang={segment.lang} value={segment.value} onError={onError} />
        ) : (
          <span className="msg-text" key={"seg" + index}>
            {renderInline(segment.value, "seg" + index)}
          </span>
        )
      )}
    </div>
  );
}
