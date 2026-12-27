// Ilya Zeldner
import { useState } from "react";
import Hint from "./Hint.jsx";
const API_KEY = import.meta.env.VITE_API_KEY;
function ModelAI() {
  const [logs, setLogs] = useState([]);
  // Tool to find available models
  const checkAvailableModels = async () => {
    addToLog("Checking available models...");
    try {
      // https://generativelanguage.googleapis.com/v1beta/models API endpoint : GET /models
      // The key goes in a header, not in the URL (URLs end up in logs and history)
      // pageSize=1000 : the default page holds only 50 models
      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000",
        { headers: { "x-goog-api-key": API_KEY } }
      ); // Fetch models
      // Check for errors
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.error) {
        addToLog(
          "API error: " + (data.error?.message ?? `HTTP ${response.status}`)
        );
      } else {
        addToLog("Success. Found these models:");
        // Filter for "generateContent" models only
        const models = (data.models ?? [])
          .filter((m) =>
            m.supportedGenerationMethods?.includes("generateContent")
          )
          .map((m) => m.name.replace("models/", "")); // Keep only content generation models ,  Clean up names for display
        setLogs((prev) => [...prev, ...models]); // Add models to logs
      }
    } catch (e) {
      addToLog("Network error: " + e.message); // Handle network errors
    }
  };
  const addToLog = (msg) => setLogs((prev) => [...prev, msg]); // Helper to add messages to log
  if (!API_KEY) {
    return (
      <p className="min-h-screen bg-slate-950 text-red-300 p-10">
        VITE_API_KEY is not set. Copy .env.example to .env, add your Gemini key,
        then restart "npm run dev".
      </p>
    );
  }

  return (
    <div className="min-h-screen bg-black text-green-400 p-10 font-mono">
      <h1 className="text-2xl mb-5">Model Diagnostics</h1>
      <div className="flex gap-4 mb-5">
        <button
          onClick={checkAvailableModels}
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-500"
        >
          1. List My Models
        </button>
      </div>
      <div className="bg-gray-900 border border-gray-700 p-5 rounded h-96 overflow-auto whitespace-pre-wrap">
        {logs.length === 0
          ? "Click 'List My Models' to start..."
          : logs.map((l, i) => <div key={i}>{l}</div>)}
      </div>
      <div className="mt-5">
        <Hint title="How to choose a model">
          <strong>Flash-Lite:</strong> fastest and cheapest, for simple or
          frequent requests. <strong>Flash:</strong> a good default for most
          apps. <strong>Pro:</strong> for the hardest reasoning, but slower and
          usually paid. Models are replaced often, so check this list if your
          code suddenly reports that a model was not found. A model can appear
          here and still have no free quota for your key.
        </Hint>
      </div>
    </div>
  );
}

export default ModelAI;
