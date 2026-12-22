import { selectForPrompt, buildMemoryMessage } from "./memoryStore.js";

// Memory is prepended as a system message, clearly framed as reference data.
// It is bounded (a few entries, a few hundred characters) so the prompt cannot
// grow without limit on a small machine.
export function withMemory(messages) {
  const entries = selectForPrompt(messages);
  const note = buildMemoryMessage(entries);

  if (!note) return { messages, memoryUsed: 0 };

  return {
    messages: [{ role: "system", content: note }, ...messages],
    memoryUsed: entries.length,
  };
}
