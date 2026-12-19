import { useEffect, useRef, useState } from "react";
import { speechSupport, startRecognition, stopRecognition } from "../services/speech.js";

// Microphone button used on the dashboard and in chat.
export default function VoiceButton({ lang, onText, onError, disabled, label = "Speak" }) {
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

  useEffect(() => {
    return () => {
      stopRecognition(recognitionRef.current);
      recognitionRef.current = null;
    };
  }, []);

  function toggle() {
    if (listening) {
      stopRecognition(recognitionRef.current);
      recognitionRef.current = null;
      setListening(false);
      return;
    }

    if (!speechSupport.recognition) {
      if (onError) {
        onError(
          new Error(
            "This browser has no speech recognition. Use Chrome or Edge, or type your message."
          )
        );
      }
      return;
    }

    setListening(true);
    recognitionRef.current = startRecognition({
      lang,
      onResult: (text) => {
        if (text) onText(text);
      },
      onError: (err) => {
        if (onError) onError(err);
        setListening(false);
      },
      onEnd: () => {
        recognitionRef.current = null;
        setListening(false);
      },
    });
  }

  return (
    <button
      type="button"
      className={"voice-btn" + (listening ? " listening" : "")}
      onClick={toggle}
      disabled={disabled}
      aria-pressed={listening}
      aria-label={listening ? "Stop listening" : label}
      title={speechSupport.recognition ? label : "Speech recognition not available in this browser"}
    >
      <span className="voice-dot" aria-hidden="true" />
      <span className="voice-text">{listening ? "Listening…" : label}</span>
    </button>
  );
}
