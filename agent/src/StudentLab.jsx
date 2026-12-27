// Part 4 of the Agent Lab: what the students build, and the idea of two agents
import { useState } from "react";
import { Choice } from "./AgentPanels.jsx";

const TASKS = [
  {
    title: "Task 1: give the agent a new tool",
    file: "src/tools.js",
    marker: "STUDENT TASK 1",
    steps: [
      "Write a function, for example simplifyExpression, next to evaluateExpression.",
      "Add it to TOOLS with a description, a Zod schema and run.",
      'Ask: "Simplify 2*x + 3*x." Nothing else has to change.',
    ],
    done: "the AI chooses your tool in part 2, and its name appears in the memory stack in part 3.",
  },
  {
    title: "Task 2: let code grade the exam",
    file: "src/AdaptiveExam.jsx",
    marker: "STUDENT TASK 2",
    steps: [
      "Add the expression and the team's derivative to ExaminerSchema.",
      'Import runTool from tools.js and call "check_derivative" with them.',
      "Replace the model's grade with isCorrect. Keep it for other questions.",
    ],
    done: "a wrong derivative fails, even when the team sounds convincing.",
  },
];

const AGENT_OPTIONS = [
  { id: "one", label: "One agent" },
  { id: "two", label: "Two agents" },
];

// Who does what, in the order it happens
const SETUPS = {
  one: {
    flow: [
      { who: "Agent", does: "Chooses tools and writes the answer" },
      { who: "Our code", does: "Compares the verdict with check_derivative" },
      { who: "Student", does: "Gets the accepted answer" },
    ],
    back: "Verdict does not match: our code sends the error back to the agent.",
    note: "This is the lab you just ran. The check is plain code (submitAnswer in tools.js): free, fast and never wrong about the verdict. But code cannot judge whether an explanation is clear.",
  },
  two: {
    flow: [
      { who: "Solver Agent", does: "Uses the tools and writes a draft answer" },
      { who: "Verifier Agent", does: "Has its own rules and memory. Looks for mistakes in the draft" },
      { who: "Student", does: "Gets the answer the Verifier accepted" },
    ],
    back: "Problem found: the Verifier's reason goes back to the Solver, which tries again.",
    note: "Each agent is its own loop with its own prompt. The Verifier sees the question and the draft, but not the Solver's memory, so it does not repeat the same mistake so easily. The price: more requests, more waiting, and a round limit so they cannot argue forever.",
  },
};

export const StudentTasks = () => (
  <div>
    <h3 className="text-sm font-semibold text-white">Student Lab Tasks</h3>
    <div className="mt-2 grid gap-4 md:grid-cols-2">
      {TASKS.map((task) => (
        <article key={task.title} className="rounded-xl bg-slate-950/60 p-4 text-sm ring-1 ring-white/10">
          <h4 className="font-semibold text-slate-100">{task.title}</h4>
          <p className="mt-0.5 text-slate-400">
            Open <code className="text-cyan-200">{task.file}</code> and search for{" "}
            <code className="text-cyan-200">{task.marker}</code>
          </p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-300">
            {task.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="mt-2 text-slate-300">
            <strong className="font-semibold text-slate-100">Done when</strong> {task.done}
          </p>
        </article>
      ))}
    </div>
  </div>
);

export const TwoAgentPreview = () => {
  const [mode, setMode] = useState("two");
  const { flow, back, note } = SETUPS[mode];
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">What if two agents share the work?</h3>
          <p className="text-sm text-slate-400">A picture of the idea. Nothing runs here.</p>
        </div>
        <Choice
          label="Show"
          name="agentCount"
          options={AGENT_OPTIONS}
          value={mode}
          onChange={setMode}
        />
      </div>
      <div className="mt-3 rounded-xl bg-slate-950/60 p-4 text-sm ring-1 ring-white/10">
        <ol className="grid gap-2 md:grid-cols-3 md:gap-6">
          {flow.map(({ who, does }, i) => (
            <li
              key={who}
              className={`relative rounded-lg p-3 ring-1 ${
                who.includes("Agent") ? "bg-cyan-400/10 ring-cyan-400/40" : "bg-white/5 ring-white/10"
              }`}
            >
              <strong className="block font-semibold text-slate-100">{who}</strong>
              <span className="text-slate-300">{does}</span>
              {i < flow.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1/2 -right-5 hidden -translate-y-1/2 text-slate-400 md:block"
                >
                  →
                </span>
              )}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-slate-300">
          <span aria-hidden="true">← </span>
          {back}
        </p>
        <p className="mt-2 text-slate-400">{note}</p>
      </div>
    </div>
  );
};
