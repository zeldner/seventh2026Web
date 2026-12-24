// Ilya Zeldner
import { useState, useRef, useEffect } from "react";
import { GoogleGenAI } from "@google/genai";
import { readableError } from "./readableError.js";
import ReactMarkdown from "react-markdown"; // For rendering markdown

// Initialize the Google Gen AI SDK
// Make sure to set VITE_API_KEY in your .env file
// WARNING: Vite copies VITE_* values into the public JS bundle.
// Run this on localhost only - never deploy it with a real key.

const API_KEY = import.meta.env.VITE_API_KEY;
const ai = API_KEY ? new GoogleGenAI({ apiKey: API_KEY }) : null; // The SDK throws without a key
const MODEL = "gemini-3.5-flash-lite";

function App() {
  const [task, setTask] = useState("");
  const [response, setResponse] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false); // Track if robot is talking
  const recognitionRef = useRef(null); // Current microphone session

  // Stop talking and listening when the component is removed
  useEffect(() => {
    return () => {
      window.speechSynthesis.cancel();
      recognitionRef.current?.abort();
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

    setIsLoading(true);
    // Don't clear response ,  so the screen doesn't jump

    try {
      // Generate AI response
      const result = await ai.models.generateContent({
        model: MODEL,
        contents: task,
      });
      const text = result.text; // A property, not a function
      if (!text) throw new Error("The model returned an empty response.");
      setResponse(text); // Update response state

      // AUTO-SPEAK: Robot speaks immediately after thinking
      speakText(text);
    } catch (error) {
      setResponse(`**Error:** ${readableError(error)}`);
    } finally {
      setIsLoading(false);
    }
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
            {isListening ? "🛑 Listening..." : "🎤 Speak to Agent"}
          </button>

          {/* RUN BUTTON */}
          <button
            onClick={handleRun}
            disabled={isLoading || !task.trim()}
            className="flex-[2] bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 text-xl disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? "Thinking..." : "🚀 Run"}
          </button>
        </div>
      </div>

      {/* RESPONSE AREA */}
      {(response || isLoading) && (
        <div className="w-full max-w-3xl bg-slate-900/80 border border-slate-800 rounded-2xl p-8 shadow-2xl backdrop-blur-sm relative min-h-[200px]">
          {/* STOP TALKING BUTTON (Top Right) */}
          {isSpeaking && (
            <button
              onClick={stopSpeaking}
              className="absolute top-4 right-4 bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-full shadow-lg animate-bounce font-bold flex gap-2 items-center"
            >
              🤫 Shhh!
            </button>
          )}

          {/* REPLAY BUTTON (Top Right - visible when not speaking) */}
          {!isSpeaking && response && (
            <button
              onClick={() => speakText(response)}
              className="absolute top-4 right-4 bg-slate-700 hover:bg-cyan-600 text-white p-3 rounded-full shadow-lg transition"
              title="Read Again"
            >
              🔊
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
        </div>
      )}
    </div>
  );
}

export default App;
