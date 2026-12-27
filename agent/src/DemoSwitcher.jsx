// Top navigation bar: switches between the four demos
import { useState } from "react";
import AdaptiveExam from "./AdaptiveExam.jsx";
import AgentLab from "./AgentLab.jsx";
import App from "./App.jsx";
import ModelAI from "./ModelAI.jsx";
import Icon from "./Icon.jsx";

const DEMOS = [
  { id: "exam", label: "Adaptive Exam" },
  { id: "agent", label: "Agent Lab" },
  { id: "voice", label: "Voice Assistant" },
  { id: "models", label: "Model List" },
];

function DemoSwitcher() {
  const [activeDemo, setActiveDemo] = useState("exam");

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-slate-700 bg-slate-900 font-sans text-slate-100">
        <nav
          aria-label="Demos"
          className="flex flex-wrap justify-center gap-2 p-2"
        >
          {DEMOS.map((demo) => (
            <button
              key={demo.id}
              onClick={() => setActiveDemo(demo.id)}
              aria-current={activeDemo === demo.id ? "page" : undefined}
              className={`rounded-lg px-4 py-1.5 text-sm font-bold transition ${
                activeDemo === demo.id
                  ? "bg-cyan-700 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {demo.label}
            </button>
          ))}
        </nav>
        <p className="bg-red-950 px-4 py-1 text-center text-xs text-red-200">
          <Icon name="alert" /> <strong>Localhost only.</strong> The API key is inside this page's
          JavaScript, so anyone who opens the page can copy it. In production,
          the key must move to a backend.
        </p>
      </header>

      {/* The exam is only hidden, so switching tabs does not erase it.
          isVisible lets it switch off its microphone and voice.
          The other demos are removed, which also stops speech and streaming. */}
      <div hidden={activeDemo !== "exam"}>
        <AdaptiveExam isVisible={activeDemo === "exam"} />
      </div>
      {activeDemo === "agent" && <AgentLab />}
      {activeDemo === "voice" && <App />}
      {activeDemo === "models" && <ModelAI />}
    </>
  );
}

export default DemoSwitcher;
