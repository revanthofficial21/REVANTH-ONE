// Minimal Server-Sent Events parser.
//
// Kept as a pure function so it can be unit tested without a browser: feed it
// text chunks (however they arrive) and it returns the complete events.
//
// Handles: events split across chunks, \r\n line endings, multiple data lines,
// comment lines, and an event with no name.

function parseBlock(raw) {
  let event = "message";
  const dataLines = [];

  for (const line of raw.split("\n")) {
    if (!line || line.startsWith(":")) continue;

    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);

    if (field === "event") event = value;
    else if (field === "data") dataLines.push(value);
  }

  if (!dataLines.length) return null;

  const data = dataLines.join("\n");
  let parsed = data;
  try {
    parsed = JSON.parse(data);
  } catch {
    // Not JSON: hand back the raw string rather than throwing.
  }

  return { event, data: parsed };
}

export function createSSEParser() {
  let buffer = "";

  return function push(chunk) {
    buffer += String(chunk || "").replace(/\r\n/g, "\n");

    const events = [];
    let index = buffer.indexOf("\n\n");

    while (index >= 0) {
      const block = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);

      const parsed = parseBlock(block);
      if (parsed) events.push(parsed);

      index = buffer.indexOf("\n\n");
    }

    return events;
  };
}
