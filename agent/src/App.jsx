// Ilya Zeldner
import { useState, useRef, useEffect } from "react";
import { GoogleGenAI } from "@google/genai";
import { readableError } from "./readableError.js";
import ReactMarkdown from "react-markdown"; // For rendering markdown
import Hint from "./Hint.jsx";
import Icon from "./Icon.jsx";

// Initialize the Google Gen AI SDK
// Make sure to set VITE_API_KEY in your .env file
// WARNING: Vite copies VITE_* values into the public JS bundle.
// Run this on localhost only - never deploy it with a real key.

const API_KEY = import.meta.env.VITE_API_KEY;
const ai = API_KEY ? new GoogleGenAI({ apiKey: API_KEY }) : null; // The SDK throws without a key
const MODEL = "gemini-3.5-flash-lite"; // Fast, so the first words appear quickly
// The permanent role and rules. The user's text is sent separately, in "contents".
const SYSTEM_INSTRUCTION =
  "You are a friendly voice assistant. Your answers are read aloud, so keep them short and clear, and avoid tables and code blocks.";

function App() {
  const [task, setTask] = useState("");
  const [response, setResponse] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false); // Track if robot is talking
  const [wasStopped, setWasStopped] = useState(false); // The user pressed Stop
  const abortRef = useRef(null); // Lets us cancel the current stream
  const recognitionRef = useRef(null); // Current microphone session

  // Stop talking, listening and streaming when the component is removed
  useEffect(() => {
    return () => {
      window.speechSynthesis.cancel();
      recognitionRef.current?.abort();
      abortRef.current?.abort();
    };
  }, []);

  // THE SPEAKING FUNCTION (Text -> Sound)

  const speakText = (textToSpeak) => {
    if (!textToSpeak) return;

    // Stop any current speech
    window.speechSynthesis.cancel();

    // Clean up symbols (*, #) so it sounds natural
    const cleanText = textToSpeak.replace(/[*#`_]/g, "");

    const utterance = new SpeechSynthesisUtterance(cleanText); // Create utterance
    utterance.lang = "en-US";
    utterance.rate = 1;

    utterance.onstart = () => setIsSpeaking(true); // Update state when speaking starts
    utterance.onend = () => setIsSpeaking(false); // Update state when speaking ends
    utterance.onerror = () => setIsSpeaking(false); // Update state on error

    window.speechSynthesis.speak(utterance); // Start speaking
  };

  const stopSpeaking = () => {
    window.speechSynthesis.cancel(); // Stop speaking
    setIsSpeaking(false); // Update state
  };

  // THE AI FUNCTION
  const handleRun = async () => {
    if (!task.trim()) return;

    stopSpeaking();
    setIsLoading(true);
    setWasStopped(false);
    setResponse("");

    const controller = new AbortController(); // The "remote control" of this request
    abortRef.current = controller;
    let text = ""; // Everything received so far

    try {
      // STREAMING: the answer arrives in small chunks while it is being written
      const stream = await ai.models.generateContentStream({
        model: MODEL,
        contents: task,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          abortSignal: controller.signal,
        },
      });

      for await (const chunk of stream) {
        if (controller.signal.aborted) break;
        text += chunk.text ?? ""; // Some chunks carry no text
        setResponse(text); // React shows the answer growing
      }

      if (!controller.signal.aborted) {
        if (!text) throw new Error("The model returned an empty response.");
        // AUTO-SPEAK: Robot speaks when the full answer is ready
        speakText(text);
      }
    } catch (error) {
      // Pressing Stop also lands here, but it is not a real error
      if (!controller.signal.aborted) {
        // Keep the part that already arrived
        setResponse(`${text}\n\n**Error:** ${readableError(error)}`);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Cancel the stream. The text that already arrived stays on the screen.
  const stopStreaming = () => {
    abortRef.current?.abort();
    setWasStopped(true);
  };

  // THE LISTENING FUNCTION (Sound -> Text)
  const startListening = () => {
    // Second click while listening = stop
    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }

    // If robot is talking, we shut it up ,  so it can listen
    if (isSpeaking) stopSpeaking();

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition; // Support for different browsers
    // Alert if not supported
    if (!SpeechRecognition) {
      alert("Browser doesn't support speech.");
      return;
    }

    const recognition = new SpeechRecognition(); // Create recognition instance
    recognitionRef.current = recognition;
    recognition.lang = "en-US";
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true); // Update state when listening starts
    recognition.onend = () => setIsListening(false); // Update state when listening ends
    recognition.onerror = (event) => {
      setIsListening(false);
      // Silence and manual stop are not real errors
      if (event.error !== "no-speech" && event.error !== "aborted") {
        setResponse(`**Microphone error:** ${event.error}`);
      }
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript; // Get the transcript from results
      setTask((prev) => (prev ? prev + " " + transcript : transcript)); // Append to existing task
    };

    recognition.start();
  };

  if (!API_KEY) {
    return (
      <p className="min-h-screen bg-slate-950 text-red-300 p-10">
        VITE_API_KEY is not set. Copy .env.example to .env, add your Gemini key,
        then restart "npm run dev".
      </p>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center p-10 gap-8 font-sans">
      <h1 className="text-5xl font-extrabold bg-linear-to-r from-blue-400 via-cyan-400 to-teal-300 bg-clip-text text-transparent tracking-tight">
        Agent v4.0
      </h1>

      <div className="w-full max-w-3xl flex flex-col gap-5">
        {/* TEXT INPUT */}
        <textarea
          className="w-full h-32 bg-slate-900 border border-slate-700 rounded-xl p-5 focus:ring-2 ring-cyan-500/50 outline-none text-lg resize-none shadow-xl"
          placeholder="Type or use the microphone..."
          value={task}
          onChange={(e) => setTask(e.target.value)}
        />

        {/* BUTTONS BAR */}
        <div className="flex gap-4 h-16">
          {/* MICROPHONE BUTTON */}
          <button
            onClick={startListening}
            className={`flex-1 rounded-xl font-bold flex items-center justify-center gap-2 transition-all text-xl ${
              isListening
                ? "bg-red-600 animate-pulse text-white border-4 border-red-900"
                : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/20"
            }`}
          >
            <Icon name={isListening ? "stop" : "mic"} />
            {isListening ? "Listening..." : "Speak to Agent"}
          </button>

          {/* RUN BUTTON (becomes STOP while the answer is streaming) */}
          {isLoading ? (
            <button
              onClick={stopStreaming}
              className="flex-[2] bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 text-xl"
            >
              <Icon name="stop" /> Stop
            </button>
          ) : (
            <button
              onClick={handleRun}
              disabled={!task.trim()}
              className="flex-[2] bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 text-xl disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Icon name="play" /> Run
            </button>
          )}
        </div>
      </div>

      {/* RESPONSE AREA */}
      {(response || isLoading || wasStopped) && (
        <div className="w-full max-w-3xl bg-slate-900/80 border border-slate-800 rounded-2xl p-8 shadow-2xl backdrop-blur-sm relative min-h-[200px]">
          {/* STOP TALKING BUTTON (Top Right) */}
          {isSpeaking && (
            <button
              onClick={stopSpeaking}
              className="absolute top-4 right-4 bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-full shadow-lg font-bold flex gap-2 items-center"
            >
              <Icon name="stop" /> Stop reading
            </button>
          )}

          {/* REPLAY BUTTON (Top Right - visible when not speaking) */}
          {!isSpeaking && !isLoading && response && (
            <button
              onClick={() => speakText(response)}
              className="absolute top-4 right-4 bg-slate-700 hover:bg-cyan-600 text-white p-3 rounded-full shadow-lg transition"
              title="Read Again"
              aria-label="Read Again"
            >
              <Icon name="speaker" className="block" />
            </button>
          )}

          {isLoading && !response ? (
            <div className="animate-pulse flex space-x-4">
              <div className="flex-1 space-y-4 py-1">
                <div className="h-4 bg-slate-700 rounded w-3/4"></div>
                <div className="h-4 bg-slate-700 rounded"></div>
              </div>
            </div>
          ) : (
            <div className="markdown">
              <ReactMarkdown>{response}</ReactMarkdown>
            </div>
          )}

          {wasStopped && (
            <p className="mt-4 text-sm text-amber-300">
              You stopped this answer.
            </p>
          )}
        </div>
      )}

      {/* CONCEPT NOTES */}
      <div className="grid w-full max-w-5xl gap-4 md:grid-cols-3">
        <Hint title="Streaming">
          <code>generateContentStream</code> sends the answer in small chunks of
          a few tokens each. The total time is about the same, but you start
          reading sooner. Stop cancels the request in the browser; tokens
          already generated may still be billed.
        </Hint>
        <Hint title="System Instructions">
          This demo always sends: <em>"{SYSTEM_INSTRUCTION}"</em> Try changing{" "}
          <code>SYSTEM_INSTRUCTION</code> in <code>App.jsx</code> and ask the
          same question again.
        </Hint>
        <Hint title="Model choice: Flash or Pro?">
          This demo uses <code>{MODEL}</code>, because a conversation needs
          speed. A Pro model reasons better on hard problems, but you wait
          longer for each answer and usually need a paid plan.
        </Hint>
      </div>
    </div>
  );
}

export default App;
