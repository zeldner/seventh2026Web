// THE BROWSER'S OWN SPEECH TOOLS (Web Speech API), as two React hooks.
// No AI model and no API key is involved here.
import { useState, useRef, useEffect, useCallback } from "react";

const LANGUAGE = "en-US";
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = Boolean(SpeechRecognition);
export const canSpeak = "speechSynthesis" in window;

// Errors that end the listening. Silence ("no-speech") does not
const MIC_ERRORS = {
  "not-allowed": "The microphone is blocked. Allow it in the browser's address bar, or type instead.",
  "service-not-allowed": "This browser does not allow speech recognition here. Type instead.",
  "audio-capture": "No microphone was found. Connect one, or type instead.",
  network: "The browser's speech service cannot be reached. Type instead.",
  "language-not-supported": "This browser cannot recognize English speech. Type instead.",
};

// MICROPHONE (sound -> text)
// Listens until stop() is called and gives every finished phrase to onPhrase,
// together with the id of the speaker who was selected when it was said.
export function useMicrophone(onPhrase) {
  const [isListening, setIsListening] = useState(false);
  const [interim, setInterim] = useState(null); // { speaker, text }: words not final yet
  const [micError, setMicError] = useState(null);
  const sessionRef = useRef(null); // The current SpeechRecognition object
  const speakerRef = useRef(null); // Who speaks next. null = do not listen again
  const onPhraseRef = useRef(onPhrase);

  useEffect(() => {
    onPhraseRef.current = onPhrase; // Always call the newest version
  });

  const start = useCallback((firstSpeaker) => {
    const listen = () => {
      const speaker = speakerRef.current; // Fixed for this session
      const session = new SpeechRecognition();
      sessionRef.current = session;
      session.lang = LANGUAGE;
      session.continuous = true; // Do not stop after the first phrase
      session.interimResults = true; // Show words while they are spoken

      session.onresult = (event) => {
        if (sessionRef.current !== session) return; // Cancelled
        let unfinished = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const text = event.results[i][0].transcript.trim();
          if (event.results[i].isFinal) {
            if (text) onPhraseRef.current(speaker, text);
          } else {
            unfinished += `${text} `;
          }
        }
        setInterim(unfinished ? { speaker, text: unfinished.trim() } : null);
      };
      session.onerror = ({ error }) => {
        if (sessionRef.current !== session) return;
        if (error === "no-speech" || error === "aborted") return;
        speakerRef.current = null;
        setMicError(MIC_ERRORS[error] ?? `Microphone error: ${error}. Type instead.`);
      };
      // The browser also ends a session by itself after a silence. Then we start
      // a new one. This is how another speaker gets their own session, too.
      session.onend = () => {
        if (sessionRef.current !== session) return;
        setInterim(null);
        if (speakerRef.current !== null) {
          listen();
        } else {
          sessionRef.current = null;
          setIsListening(false);
        }
      };

      try {
        session.start();
      } catch (error) {
        sessionRef.current = null;
        speakerRef.current = null;
        setIsListening(false);
        setMicError(`The microphone did not start: ${error.message}`);
      }
    };

    if (!canListen) return;
    speakerRef.current = firstSpeaker;
    setMicError(null);
    if (sessionRef.current) return; // Still closing: onend starts the new session
    setIsListening(true);
    listen();
  }, []);

  // stop() lets the browser finish the last phrase first
  const stop = useCallback(() => {
    speakerRef.current = null;
    sessionRef.current?.stop();
  }, []);

  // The words already spoken stay with the old speaker, the next ones go to the new one
  const changeSpeaker = useCallback((speaker) => {
    if (speakerRef.current === null || speakerRef.current === speaker) return;
    speakerRef.current = speaker;
    sessionRef.current?.stop();
  }, []);

  // cancel() ends at once. Unfinished words are dropped
  const cancel = useCallback(() => {
    const session = sessionRef.current;
    sessionRef.current = null;
    speakerRef.current = null;
    session?.abort();
    setInterim(null);
    setIsListening(false);
  }, []);

  useEffect(
    () => () => {
      const session = sessionRef.current;
      sessionRef.current = null;
      speakerRef.current = null;
      session?.abort();
    },
    []
  );

  return { isListening, interim, micError, start, stop, changeSpeaker, cancel };
}

// "x^2 * sin(x)" is hard to follow by ear, so say it in words
const toSpokenText = (text) =>
  text
    .replace(/\*\*|[#`_$\\]/g, "")
    .replace(/\^(2|\(2\))(?!\.?\d)/g, " squared")
    .replace(/\^(3|\(3\))(?!\.?\d)/g, " cubed")
    .replace(/\^/g, " to the power of ")
    .replace(/\*/g, " times ")
    .replace(/([\dx)])\s*\/\s*([\dx(])/g, "$1 over $2")
    .replace(/ {2,}/g, " ");

// SPEAKERS (text -> sound)
export function useReadAloud() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const queueRef = useRef([]); // Also keeps the utterances alive until they are spoken

  const hush = useCallback(() => {
    queueRef.current = [];
    if (canSpeak) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, []);

  const speak = useCallback((text) => {
    if (!canSpeak) return;
    window.speechSynthesis.cancel();
    // One utterance per sentence, because some voices cut off a long text
    const queue = toSpokenText(text)
      .split(/(?<=[.!?])\s+|\n+/)
      .filter((sentence) => sentence.trim())
      .map((sentence) => {
        const utterance = new SpeechSynthesisUtterance(sentence);
        utterance.lang = LANGUAGE;
        return utterance;
      });
    if (queue.length === 0) return;
    queueRef.current = queue;
    // Ignore the end of a text that was already replaced by a newer one
    const finish = () => {
      if (queueRef.current === queue) setIsSpeaking(false);
    };
    queue.at(-1).onend = finish;
    for (const utterance of queue) {
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
    }
    setIsSpeaking(true);
  }, []);

  useEffect(
    () => () => {
      if (canSpeak) window.speechSynthesis.cancel();
    },
    []
  );

  return { isSpeaking, speak, hush };
}
