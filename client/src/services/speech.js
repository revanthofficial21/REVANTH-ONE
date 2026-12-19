// Browser Web Speech API wrapper. Feature detection happens once, and every
// failure is reported back to the caller so the UI can explain it.

const RecognitionCtor =
  typeof window !== "undefined"
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

export const speechSupport = {
  recognition: Boolean(RecognitionCtor),
  synthesis: typeof window !== "undefined" && "speechSynthesis" in window,
};

export const LANGUAGE_OPTIONS = [
  { value: "en-IN", label: "English (India)" },
  { value: "en-US", label: "English (US)" },
  { value: "hi-IN", label: "Hindi" },
  { value: "te-IN", label: "Telugu" },
];

const RECOGNITION_ERRORS = {
  "not-allowed":
    "Microphone access was blocked. Allow the microphone for this site in the browser address bar, then try again.",
  "service-not-allowed": "The browser blocked speech recognition for this page.",
  "no-speech": "No speech was detected. Try again and speak a little closer to the microphone.",
  "audio-capture": "No microphone was found. Check Windows sound settings.",
  network:
    "Speech recognition needs an internet connection in Chrome and Edge. Check the connection or type instead.",
  aborted: "Listening stopped.",
};

export function startRecognition({ lang = "en-IN", onResult, onError, onEnd }) {
  if (!RecognitionCtor) {
    if (onError) {
      onError(
        new Error(
          "This browser has no speech recognition. Use Chrome or Edge on Windows, or type your message."
        )
      );
    }
    return null;
  }

  const recognition = new RecognitionCtor();
  recognition.lang = lang;
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    let text = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      text += event.results[i][0].transcript;
    }
    if (onResult) onResult(text.trim());
  };

  recognition.onerror = (event) => {
    if (onError) {
      onError(
        new Error(RECOGNITION_ERRORS[event.error] || "Speech recognition error: " + event.error)
      );
    }
  };

  recognition.onend = () => {
    if (onEnd) onEnd();
  };

  try {
    recognition.start();
  } catch (err) {
    if (onError) onError(err);
    return null;
  }

  return recognition;
}

export function stopRecognition(recognition) {
  if (recognition) {
    try {
      recognition.stop();
    } catch {
      /* already stopped */
    }
  }
}

export function speak(text, { lang = "en-IN", rate = 1, onEnd } = {}) {
  if (!speechSupport.synthesis) {
    if (onEnd) onEnd(new Error("This browser cannot speak text aloud."));
    return false;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.rate = rate;

  const voices = window.speechSynthesis.getVoices() || [];
  const exact = voices.find((v) => v.lang === lang);
  const base = lang.split("-")[0];
  const partial = voices.find((v) => v.lang && v.lang.replace("_", "-").startsWith(base));
  if (exact || partial) utterance.voice = exact || partial;

  utterance.onend = () => {
    if (onEnd) onEnd(null);
  };
  utterance.onerror = (event) => {
    if (onEnd) onEnd(new Error("Speech playback failed: " + (event.error || "unknown")));
  };

  window.speechSynthesis.speak(utterance);
  return true;
}

export function stopSpeaking() {
  if (speechSupport.synthesis) window.speechSynthesis.cancel();
}
