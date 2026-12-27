// Agent Lab - run an agent, watch its budget, and step in when needed
import { useState, useRef, useEffect } from "react";
import { GoogleGenAI } from "@google/genai";
import {
  runAgent, countQuestionTokens, MAX_STEPS, MODELS, TRIMMED_STEPS, THINKING_LEVELS,
} from "./agentLoop.js";
import {
  Part, StatusBanner, PhaseTracker, Slider, Choice, ApprovalPanel, RunBudget,
  CompareBadge, Timeline, RunHistory,
} from "./AgentPanels.jsx";
import MemoryStack from "./MemoryStack.jsx";
import { StudentTasks, TwoAgentPreview } from "./StudentLab.jsx";
import { readableError } from "./readableError.js";
import Hint from "./Hint.jsx";
import Icon from "./Icon.jsx";

// WARNING: Vite copies VITE_* values into the public JS bundle.
// Run this on localhost only - never deploy it with a real key.
const API_KEY = import.meta.env.VITE_API_KEY;
const ai = API_KEY ? new GoogleGenAI({ apiKey: API_KEY }) : null; // The SDK throws without a key

// Everything the student can control. A run keeps a copy of the values it started with
const DEFAULT_SETTINGS = {
  model: MODELS[0].id,
  thinkingLevel: "low",
  maxOutputTokens: 1024,
  maxSteps: MAX_STEPS,
  memory: "full",
  approval: false, // Pause before every tool?
};

// Our own code needs less than a millisecond, too fast to see. So the screen holds
// these phases for a moment. Set it to 0 to run at full speed
const HOLD_MS = 700;
const HELD_PHASES = ["chose", "running", "returned"];

const LABEL = "text-[11px] font-semibold tracking-wider text-slate-400 uppercase";

const EXAMPLES = [
  {
    name: "wrong answer",
    text: "I think the derivative of x^2 * sin(x) is 2x * cos(x). Am I right?",
  },
  {
    name: "two forms",
    text: "Is 2 sin(x) cos(x) the derivative of sin(x)^2? My friend wrote sin(2x).",
  },
  {
    name: "grading rules",
    text: "What is the pass mark, and must I simplify my answer?",
  },
  {
    name: "many steps",
    text: "Calculate x^2 * sin(x) at x = 1, then at x = 2, then at x = 3. Make only one tool call at a time. Which value is the largest?",
  },
];

const MEMORY_MODES = {
  full: { label: "Full", keepSteps: Infinity },
  trimmed: { label: "Trimmed", keepSteps: TRIMMED_STEPS },
};
const MEMORY_OPTIONS = Object.entries(MEMORY_MODES).map(([id, mode]) => ({
  id,
  label: mode.label,
}));
const THINKING_OPTIONS = THINKING_LEVELS.map((level) => ({ id: level, label: level }));

// "Set it up" fills in these controls. The student still presses Run
const CHALLENGES = [
  {
    title: "1. Run out of steps",
    text: "Run Example 4 with only 2 steps. What did you pay for, and what did you get? Find the smallest limit that works.",
    example: 3,
    setup: { maxSteps: 2, memory: "full", approval: false },
  },
  {
    title: "2. Full or trimmed memory?",
    text: "Run Example 4 with Memory on Full, then switch to Trimmed and run it again. Compare the input tokens. Did the agent forget a value?",
    example: 3,
    setup: { maxSteps: 6, memory: "full", approval: false },
  },
  {
    title: "3. Be the supervisor",
    text: 'Approve check_derivative. When the agent wants to submit_answer, deny it with: "Name the rule I forgot." How does the answer change?',
    example: 0,
    setup: { maxSteps: 6, memory: "full", approval: true },
  },
  {
    title: "4. What does thinking cost?",
    text: 'Run Example 2 with thinking "low", then switch to "high" and run it again. Read "Compare with last run": which numbers changed, and was the answer better?',
    example: 1,
    setup: { maxSteps: 6, memory: "full", approval: false, thinkingLevel: "low" },
  },
];

const VERDICTS = {
  correct: "Correct (verified by check_derivative)",
  incorrect: "Incorrect (verified by check_derivative)",
  not_graded: "Answer (nothing was graded)",
};

// Adds up one run. A token total stays undefined if Gemini reported nothing
const addUp = (steps) => {
  const totals = { modelMs: 0 };
  for (const { usage, modelMs = 0 } of steps) {
    totals.modelMs += modelMs;
    for (const key of ["input", "output", "visible", "thinking", "cached", "total"]) {
      if (usage) totals[key] = (totals[key] ?? 0) + (usage[key] ?? 0);
    }
  }
  return totals;
};

// A rough guess (about 4 characters per token), used until Gemini has counted
const guessTokens = (text) => ({ count: Math.ceil(text.length / 4), isExact: false });

// The one sentence that tells the student what is happening now
const describeStatus = ({ isRunning, pending, loop, stepsUsed, maxSteps, finished }) => {
  if (pending) {
    return {
      tone: "paused",
      message: `Paused in step ${stepsUsed}: the AI asked for ${pending.call.name}. Nothing runs until you decide below.`,
    };
  }
  if (isRunning) {
    const phases = {
      asking: "Asking the AI what to do next...",
      chose: `The AI chose ${loop?.tool}. It can only ask, so nothing has run yet.`,
      running:
        loop?.tool === "submit_answer"
          ? "Our JavaScript is checking the final answer."
          : `Our JavaScript is running ${loop?.tool} in your browser.`,
      returned: "The result goes back to the AI with the next request.",
    };
    return {
      tone: "thinking",
      message: `Step ${stepsUsed} of ${maxSteps}: ${phases[loop?.phase] ?? phases.asking}`,
    };
  }
  if (!finished) {
    return {
      tone: "idle",
      message: "Ready: pick an example or type a question, then click Run Agent.",
    };
  }

  const { outcome, steps, total, modelMs, errorText } = finished;
  const tokens =
    total === undefined
      ? "tokens not reported"
      : `${total.toLocaleString("en-US")} total tokens`;
  const messages = {
    answered: `Finished in ${steps} ${steps === 1 ? "step" : "steps"} (${tokens}, ${(modelMs / 1000).toFixed(1)} seconds of AI time).`,
    stopped: `You stopped the agent in step ${steps}, so there is no answer. Click Run Agent to start again.`,
    "step limit": `Step limit reached: the agent used all ${maxSteps} steps before it had an accepted answer (${tokens}). ${
      maxSteps < MAX_STEPS
        ? "Raise Max steps and try again."
        : "Try a simpler question."
    }`,
    error: `The run failed in step ${steps}: ${errorText}`,
  };
  return { tone: outcome, message: messages[outcome] };
};

function AgentLab() {
  const [question, setQuestion] = useState(EXAMPLES[0].text);
  const [events, setEvents] = useState([]); // The trace
  const [answer, setAnswer] = useState(null);
  const [finished, setFinished] = useState(null); // How the last run ended
  const [isRunning, setIsRunning] = useState(false);
  const abortRef = useRef(null); // Lets us cancel the current run

  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const change = (changes) => setSettings((prev) => ({ ...prev, ...changes }));

  const [pending, setPending] = useState(null); // The tool call waiting for a decision
  const [loop, setLoop] = useState(null); // { phase, step, tool }: where the loop is now
  const [steps, setSteps] = useState([]); // Budget: one item per model call
  const [questionTokens, setQuestionTokens] = useState(() => guessTokens(""));
  const [runSettings, setRunSettings] = useState(null); // The settings this run started with
  const [runNumber, setRunNumber] = useState(0); // Each run gets a fresh memory stack
  const statusRef = useRef(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startedAtRef = useRef(0);
  const [runs, setRuns] = useState([]); // Finished runs, newest first

  // Stop the agent when the component is removed
  useEffect(() => () => abortRef.current?.abort(), []);

  // The clock keeps moving while the agent runs, also while it waits for you
  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(
      () => setElapsedMs(performance.now() - startedAtRef.current),
      100
    );
    return () => clearInterval(timer);
  }, [isRunning]);

  // Shows the approval panel and waits. The agent loop is paused on this promise
  const askHuman = (call, step, signal) =>
    new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      setPending({ call, step, resolve });
    }).finally(() => setPending(null));

  // The loop reports every phase here, and waits until the screen has shown it
  const showPhase = (next, signal) =>
    new Promise((resolve, reject) => {
      setLoop(next);
      if (!HELD_PHASES.includes(next.phase)) {
        resolve();
        return;
      }
      const timer = setTimeout(resolve, HOLD_MS);
      signal.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          reject(signal.reason);
        },
        { once: true }
      );
    });

  const applyChallenge = ({ example, setup }) => {
    setQuestion(EXAMPLES[example].text);
    change(setup);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleRun = async () => {
    const controller = new AbortController();
    abortRef.current = controller;
    setEvents([]);
    setAnswer(null);
    setFinished(null);
    setRunSettings(settings);
    setRunNumber((n) => n + 1);
    // Small screens: the status is below the controls, so bring it into view
    statusRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    setSteps([]);
    setElapsedMs(0);
    startedAtRef.current = performance.now();
    setIsRunning(true);

    // For the memory stack: how many tokens is the question alone? This free
    // request runs next to the agent. If it fails, the guess stays on screen
    setQuestionTokens(guessTokens(question));
    countQuestionTokens({ ai, model: settings.model, question, signal: controller.signal })
      .then((count) => {
        if (abortRef.current === controller) setQuestionTokens({ count, isExact: true });
      })
      .catch(() => {});

    const runSteps = []; // The same data as "steps", but up to date inside this function
    let outcome = "answered";
    let errorText = null;

    const handleEvent = (event) => {
      if (event.type === "request") {
        runSteps.push(event);
        setSteps([...runSteps]);
      } else if (event.type === "usage") {
        runSteps.push({ ...runSteps.pop(), ...event });
        setSteps([...runSteps]);
      } else {
        setEvents((prev) => [...prev, event]);
      }
    };

    try {
      const result = await runAgent({
        ai,
        model: settings.model,
        generation: {
          maxOutputTokens: settings.maxOutputTokens,
          thinkingConfig: { thinkingLevel: settings.thinkingLevel },
        },
        question,
        signal: controller.signal,
        onEvent: handleEvent,
        onPhase: (next) => showPhase(next, controller.signal),
        maxSteps: settings.maxSteps,
        keepSteps: MEMORY_MODES[settings.memory].keepSteps,
        askHuman: settings.approval
          ? (call, step) => askHuman(call, step, controller.signal)
          : undefined,
      });
      if (result) {
        setAnswer(result);
        handleEvent({
          type: "accepted",
          step: runSteps.length,
          tool: "submit_answer",
          data: result,
        });
      } else {
        outcome = "step limit";
      }
    } catch (error) {
      outcome = controller.signal.aborted ? "stopped" : "error";
      errorText = readableError(error);
    } finally {
      const elapsed = performance.now() - startedAtRef.current;
      setElapsedMs(elapsed);
      setIsRunning(false);
      setLoop(null);
      const run = {
        id: startedAtRef.current,
        question,
        ...settings,
        steps: runSteps.length,
        ...addUp(runSteps),
        elapsedMs: elapsed,
        outcome,
        errorText,
      };
      setFinished(run);
      setRuns((prev) => [run, ...prev].slice(0, 5));
    }
  };

  if (!API_KEY) {
    return (
      <p className="min-h-screen bg-slate-950 text-red-300 p-10">
        VITE_API_KEY is not set. Copy .env.example to .env, add your Gemini key,
        then restart "npm run dev".
      </p>
    );
  }

  const status = describeStatus({
    isRunning,
    pending,
    loop,
    stepsUsed: Math.max(1, steps.length),
    maxSteps: runSettings?.maxSteps,
    finished,
  });
  const stopRun = () => abortRef.current?.abort();
  const shownSettings = runSettings ?? settings; // Before the first run: a preview
  const isDenied =
    loop !== null && events.findLast((e) => e.step === loop.step)?.type === "denied";
  // step number -> the tools the AI asked for. The memory stack names them
  const calledTools = {};
  for (const event of events) {
    if (event.type === "call") (calledTools[event.step] ??= []).push(event.tool);
  }

  const isTrimmed = shownSettings.memory === "trimmed";

  return (
    <div className="min-h-screen bg-slate-950 px-6 py-6 font-sans text-slate-100 short:py-4">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 short:gap-4">
        <header>
          <h1 className="text-xl font-semibold tracking-tight text-white">Agent Lab</h1>
          <p className="text-sm text-slate-400">
            You ask, the AI chooses a tool, our JavaScript runs it, and the result goes back
            to the AI, until it is done. Follow the numbers.
          </p>
        </header>

        <Part
          number="1"
          title="Configure & Ask"
          text="Pick an example or type a question. Settings are locked while the agent runs."
        >
          <div className="grid gap-x-8 gap-y-4 lg:grid-cols-12">
            <div className="flex min-w-0 flex-col gap-3 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-1.5">
                {EXAMPLES.map((example, i) => (
                  <button
                    key={example.name}
                    onClick={() => setQuestion(example.text)}
                    disabled={isRunning}
                    title={example.text}
                    className={`rounded-full px-2.5 py-1 text-xs ring-1 hover:bg-white/10 hover:text-white disabled:opacity-50 ${
                      question === example.text
                        ? "bg-cyan-400/15 text-cyan-100 ring-cyan-400/50"
                        : "bg-white/5 text-slate-300 ring-white/10"
                    }`}
                  >
                    Example {i + 1}: {example.name}
                  </button>
                ))}
              </div>
              <textarea
                aria-label="Question for the agent"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Type a question for the agent"
                className="h-20 w-full resize-none rounded-xl bg-slate-950/60 px-3 py-2 text-sm leading-snug ring-1 ring-white/10 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-cyan-400 short:h-16"
              />
              {isRunning ? (
                <button
                  onClick={stopRun}
                  className="self-start rounded-xl bg-red-600 px-6 py-2.5 text-sm font-semibold hover:bg-red-500"
                >
                  <Icon name="stop" /> Stop
                </button>
              ) : (
                <button
                  onClick={handleRun}
                  disabled={!question.trim()}
                  className="self-start rounded-xl bg-cyan-400 px-6 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                >
                  <Icon name="play" /> Run Agent
                </button>
              )}
            </div>

            {/* Locked during a run, so the comparison stays fair */}
            <fieldset
              disabled={isRunning}
              className="flex min-w-0 flex-col gap-4 disabled:opacity-60 lg:col-span-5"
            >
              <legend className="sr-only">Model and agent settings</legend>
              <label
                className={`flex min-w-0 items-center gap-2.5 ${isRunning ? "" : "cursor-pointer"}`}
              >
                <input
                  type="checkbox"
                  role="switch"
                  checked={settings.approval}
                  onChange={(e) => change({ approval: e.target.checked })}
                  className="peer sr-only"
                />
                {/* The switch: a track, and a knob that slides when it is on */}
                <span
                  aria-hidden="true"
                  className="relative h-5 w-9 shrink-0 rounded-full bg-slate-600 ring-white transition peer-checked:bg-cyan-400 peer-focus-visible:ring-2 after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4"
                />
                <span className="min-w-0">
                  <strong className="block text-sm leading-tight font-semibold">
                    Human-in-the-Loop: {settings.approval ? "on" : "off"}
                  </strong>
                  <span className="block text-xs leading-snug text-slate-400">
                    Pause before every tool call, so you can approve or deny it.
                  </span>
                </span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <Choice
                  label="Memory"
                  name="memory"
                  options={MEMORY_OPTIONS}
                  value={settings.memory}
                  onChange={(memory) => change({ memory })}
                  note={`Which past steps are sent again. Full sends all of them. Trimmed sends only the last ${TRIMMED_STEPS}: fewer input tokens per step, but the agent can forget a result.`}
                />
                <Choice
                  label="Thinking level"
                  name="thinkingLevel"
                  options={THINKING_OPTIONS}
                  value={settings.thinkingLevel}
                  onChange={(thinkingLevel) => change({ thinkingLevel })}
                  note="How long the model reasons, hidden, before each decision. Higher = more output tokens and a longer wait."
                />
              </div>
              <details className="text-xs text-slate-400">
                <summary className="cursor-pointer hover:text-cyan-300">
                  More settings: {settings.model}, {settings.maxSteps} steps,{" "}
                  {settings.maxOutputTokens} output tokens
                </summary>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <label
                    className="block min-w-0"
                    title="flash-lite is built for speed and low cost. flash is stronger and thinks more by default."
                  >
                    <span className={`block ${LABEL}`}>Model</span>
                    <select
                      value={settings.model}
                      onChange={(e) => change({ model: e.target.value })}
                      className="mt-1 block w-full rounded-lg bg-slate-950 px-2 py-1.5 font-mono text-xs text-slate-100 ring-1 ring-white/10"
                    >
                      {MODELS.map((model) => (
                        <option key={model.id}>{model.id}</option>
                      ))}
                    </select>
                  </label>
                  <Slider
                    label="Max steps"
                    note="The budget: the loop stops after this many requests to the AI."
                    min="2"
                    max={MAX_STEPS}
                    value={settings.maxSteps}
                    onChange={(maxSteps) => change({ maxSteps })}
                  />
                  <Slider
                    label="Max output"
                    note="Max output tokens per step: the visible reply and the hidden thinking together. Too low cuts the reply off (finish: MAX_TOKENS)."
                    min="256"
                    max="4096"
                    step="128"
                    value={settings.maxOutputTokens}
                    onChange={(maxOutputTokens) => change({ maxOutputTokens })}
                  />
                </div>
              </details>
            </fieldset>
          </div>
        </Part>

        {/* 2 and 3 show the same moment, so they stand side by side on a wide screen.
            scroll-mt leaves room for the navigation bar that stays on top */}
        <div
          ref={statusRef}
          className="grid scroll-mt-36 grid-cols-1 items-start gap-5 sm:scroll-mt-24 lg:grid-cols-2 short:gap-4"
        >
          <Part
            number="2"
            title="Live Execution Loop"
            text="What the agent is doing now. One step is one request to the AI."
          >
            <div className="flex flex-col gap-4">
              <PhaseTracker
                current={loop}
                maxSteps={shownSettings.maxSteps}
                hasApproval={shownSettings.approval}
                isDenied={isDenied}
              />
              <StatusBanner
                {...status}
                onStop={isRunning && !pending ? stopRun : undefined}
              />

              {pending && (
                <ApprovalPanel
                  key={events.length} // A new call gets a new, empty form
                  call={pending.call}
                  step={pending.step}
                  maxSteps={shownSettings.maxSteps}
                  onDecide={pending.resolve}
                  onStop={stopRun}
                />
              )}

              {answer && (
                <div className="max-h-48 overflow-y-auto rounded-xl bg-slate-950/60 px-4 py-3 text-sm ring-1 ring-cyan-400/50">
                  <h3 className="font-semibold text-cyan-200">{VERDICTS[answer.verdict]}</h3>
                  <p className="whitespace-pre-wrap break-words text-slate-100">
                    {answer.answer}
                  </p>
                </div>
              )}

              <Timeline
                steps={steps}
                events={events}
                isRunning={isRunning}
                isPaused={Boolean(pending)}
                isTrimmed={isTrimmed}
              />

              {steps.length > 0 && (
                <RunBudget
                  stepsUsed={steps.length}
                  maxSteps={shownSettings.maxSteps}
                  isTrimmed={isTrimmed}
                  totals={addUp(steps)}
                  elapsedMs={elapsedMs}
                />
              )}
              {runs.length > 0 && (
                <>
                  <CompareBadge runs={runs} isRunning={isRunning} />
                  <RunHistory runs={runs} />
                </>
              )}
            </div>
          </Part>

          <Part
            number="3"
            title="Live Memory Stack & KV-Cache Growth"
            text="The AI remembers nothing. Its only memory is the prompt we send in every step."
          >
            <MemoryStack
              key={runNumber}
              steps={steps}
              calledTools={calledTools}
              question={question}
              // Before the first run: a live estimate of the question you are typing
              questionTokens={steps.length > 0 ? questionTokens : guessTokens(question)}
              isTrimmed={isTrimmed}
              hasEnded={!isRunning}
              model={MODELS.find((model) => model.id === shownSettings.model)}
            />
          </Part>
        </div>

        <Part
          number="4"
          title="Hands-On & Multi-Agent Preview"
          text="Change the code yourself, then think one step further."
        >
          <div className="flex flex-col gap-6">
            <StudentTasks />
            <TwoAgentPreview />

            <details>
              <summary className="cursor-pointer text-sm font-semibold text-slate-200 hover:text-cyan-300">
                Four experiments without code
              </summary>
              <div className="mt-3 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {CHALLENGES.map((challenge) => (
                  <div
                    key={challenge.title}
                    className="flex flex-col rounded-xl bg-slate-950/60 p-4 text-sm ring-1 ring-white/10"
                  >
                    <strong className="mb-1 font-semibold text-slate-100">
                      {challenge.title}
                    </strong>
                    <p className="mb-3 flex-1 text-slate-300">{challenge.text}</p>
                    <button
                      onClick={() => applyChallenge(challenge)}
                      disabled={isRunning}
                      className="rounded-lg bg-white/10 py-1.5 font-semibold hover:bg-white/20 disabled:opacity-50"
                    >
                      Set it up
                    </button>
                  </div>
                ))}
              </div>
            </details>

            <details>
              <summary className="cursor-pointer text-sm font-semibold text-slate-200 hover:text-cyan-300">
                Concept notes: steps, memory, thinking and verification
              </summary>
              <div className="mt-3 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Hint title="Steps are your budget">
                  Each step is one API request that costs time, tokens and quota. A step
                  limit stops an agent that is stuck, but a limit that is too low wastes
                  everything already spent. The loop is in <code>agentLoop.js</code>.
                </Hint>
                <Hint title="Memory costs tokens">
                  The model remembers nothing, so we send the history again on every
                  step. That is why step 2 costs more input than step 1. Trimming drops
                  old steps, but the agent can forget a result and repeat work. The rules
                  and tool schemas are always sent.
                </Hint>
                <Hint title="Thinking is paid twice">
                  Before it answers, the model reasons in hidden "thinking" tokens. You
                  never see them, but they count as output and take time. Then they are
                  sent back as input on the next step. A higher thinking level can help
                  on hard questions. On easy ones it only costs more.
                </Hint>
                <Hint title="Who checks the agent?">
                  Our code accepts "correct" or "incorrect" only if it matches a real
                  check. You can also approve each tool yourself. Read the inputs: the
                  model may have copied the question wrongly.
                </Hint>
              </div>
            </details>
          </div>
        </Part>
      </div>
    </div>
  );
}

export default AgentLab;
