// Shared defaults. Kept in its own module so Settings and App can both use it
// without importing each other.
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
