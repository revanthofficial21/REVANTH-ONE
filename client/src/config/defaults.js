// Settings come from localStorage, which can hold stale or hand-edited values
// (an older version, a browser sync, a curious user). Every field is coerced
// here so a bad value degrades to a default instead of crashing the app.
export const LANGUAGE_OPTIONS = [
  { value: "en-IN", label: "English (India)" },
  { value: "en-US", label: "English (US)" },
  { value: "hi-IN", label: "Hindi" },
  { value: "te-IN", label: "Telugu" },
];

const LANG_VALUES = LANGUAGE_OPTIONS.map((option) => option.value);

export const DEFAULT_SETTINGS = {
  apiBase: "",
  authToken: "",
  lang: "en-IN",
  rate: 1,
  autoSpeak: false,
  voiceInput: true,
};

export const MAX_MESSAGE_CHARS = 4000;
export const MAX_CONTEXT_MESSAGES = 20;

// Number(null) and Number("") are 0, which would clamp to the lowest rate
// instead of falling back to the default. Blank values count as "not set".
function toNumberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function sanitizeSettings(raw) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};

  const rate = toNumberOrNull(source.rate);
  const safeRate = rate === null ? DEFAULT_SETTINGS.rate : Math.min(1.6, Math.max(0.6, rate));

  return {
    apiBase: typeof source.apiBase === "string" ? source.apiBase : DEFAULT_SETTINGS.apiBase,
    authToken: typeof source.authToken === "string" ? source.authToken : DEFAULT_SETTINGS.authToken,
    lang: LANG_VALUES.includes(source.lang) ? source.lang : DEFAULT_SETTINGS.lang,
    rate: safeRate,
    autoSpeak: Boolean(source.autoSpeak),
    voiceInput: source.voiceInput === undefined ? DEFAULT_SETTINGS.voiceInput : Boolean(source.voiceInput),
  };
}

// A stored message that is missing fields should not break the renderer either.
export function sanitizeMessages(raw) {
  if (!Array.isArray(raw)) return [];

  return raw
    .filter((item) => item && typeof item === "object" && typeof item.content === "string")
    .map((item, index) => ({
      id: typeof item.id === "string" ? item.id : "restored-" + index,
      role: item.role === "user" ? "user" : "assistant",
      content: item.content,
      at: toNumberOrNull(item.at) ?? Date.now(),
      mode: typeof item.mode === "string" ? item.mode : undefined,
      model: typeof item.model === "string" ? item.model : undefined,
      latencyMs: toNumberOrNull(item.latencyMs) ?? undefined,
    }));
}
