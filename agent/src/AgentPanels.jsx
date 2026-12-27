// The panels of the Agent Lab: status, loop phases, controls, human decision, run summary,
// run comparison and timeline. The memory stack is in MemoryStack.jsx
import { useState, useRef, useEffect } from "react";
import Icon from "./Icon.jsx";
import { TOOL_NAMES } from "./agentLoop.js";

const seconds = (ms) => `${(ms / 1000).toFixed(1)}s`;
const count = (value) => value?.toLocaleString("en-US") ?? "-"; // "-" = not reported
const signed = (value) => `${value > 0 ? "+" : ""}${count(value)}`; // +134 or -20

const CARD = "rounded-2xl bg-slate-900/70 ring-1 ring-white/10";
const LABEL = "text-[11px] font-semibold tracking-wider text-slate-400 uppercase";

// One numbered part of the page
export const Part = ({ number, title, text, className = "", children }) => (
  <section aria-label={title} className={`min-w-0 p-5 short:p-4 ${CARD} ${className}`}>
    <div className="mb-4 flex items-start gap-3 short:mb-3">
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-cyan-200 ring-1 ring-cyan-400"
      >
        {number}
      </span>
      <div className="min-w-0">
        <h2 className="leading-7 font-semibold text-white">{title}</h2>
        <p className="text-sm text-slate-400">{text}</p>
      </div>
    </div>
    {children}
  </section>
);

// STATUS BANNER: one sentence that says what is happening now
const TONES = {
  idle: { icon: "info", style: "bg-white/5 ring-white/10 text-slate-300" },
  thinking: { icon: "loader", style: "bg-cyan-400/10 ring-cyan-400/50 text-cyan-50", spin: true },
  paused: { icon: "pause", style: "bg-cyan-400/10 ring-cyan-400 text-cyan-50" },
  answered: { icon: "check", style: "bg-cyan-400/10 ring-cyan-400/50 text-cyan-50" },
  stopped: { icon: "stop", style: "bg-white/10 ring-white/25 text-slate-100" },
  "step limit": { icon: "alert", style: "bg-amber-400/10 ring-amber-400/60 text-amber-50" },
  error: { icon: "alert", style: "bg-red-500/10 ring-red-400/60 text-red-50" },
};

export const StatusBanner = ({ tone, message, onStop }) => {
  const { icon, style, spin } = TONES[tone];
  return (
    <div className={`flex items-center gap-3 rounded-2xl px-4 py-2.5 ring-1 ${style}`}>
      <Icon name={icon} className={spin ? "motion-safe:animate-spin" : ""} />
      <p role="status" className="min-w-0 flex-1 break-words text-sm font-medium">
        {message}
      </p>
      {/* Small screens only: the main Stop button may be out of view there */}
      {onStop && (
        <button
          onClick={onStop}
          className="rounded-lg bg-red-600 px-3 py-1 text-sm font-semibold hover:bg-red-500 lg:hidden"
        >
          Stop
        </button>
      )}
    </div>
  );
};

// LOOP PHASES: where is the agent inside the current step?
const PHASES = [
  { id: "asking", label: "Asking AI" },
  { id: "chose", label: "AI Chose Tool" },
  { id: "approval", label: "Waiting for Approval" },
  { id: "running", label: "Running JS Tool" },
  { id: "returned", label: "Result Returned to AI" },
];

// current = { phase, step, tool }, or null when no agent is running
export const PhaseTracker = ({ current, maxSteps, hasApproval, isDenied }) => {
  const position = PHASES.findIndex((phase) => phase.id === current?.phase);
  return (
    <div>
      <p className="mb-1.5 flex justify-between gap-3 text-xs text-slate-400">
        <span>
          {current ? `Inside step ${current.step} of ${maxSteps}` : "Every step goes through these phases"}
        </span>
        <span>
          <Icon name="loop" className="h-3 w-3" /> repeats until the answer is accepted
        </span>
      </p>
      <ol aria-label="Loop phases" className="grid gap-1.5 sm:grid-cols-5">
        {PHASES.map((phase, i) => {
          const isNow = i === position;
          const isOff = phase.id === "approval" && !hasApproval;
          const isSkipped = phase.id === "running" && isDenied && position > i;
          const isDone = position > i && !isOff && !isSkipped;
          let note = "";
          if (isOff) note = "off";
          else if (isSkipped) note = "skipped: denied";
          else if (isNow) note = "now";
          else if (isDone) note = "done";
          return (
            <li
              key={phase.id}
              aria-current={isNow ? "step" : undefined}
              className={`flex items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 text-xs leading-tight font-semibold ring-1 transition-colors sm:min-h-14 sm:flex-col sm:items-start sm:justify-center ${
                isNow
                  ? "bg-cyan-400 text-slate-950 ring-cyan-400"
                  : isDone
                    ? "text-cyan-100 ring-cyan-400/50"
                    : "text-slate-400 ring-white/10"
              }`}
            >
              {phase.label}
              <span
                className={`text-[11px] font-normal ${isSkipped ? "text-amber-200" : ""}`}
              >
                {note}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

// A slider with its current value. The note appears when you point at it
export const Slider = ({ label, note, value, onChange, ...range }) => (
  <label className="block min-w-0" title={note}>
    <span className={`flex justify-between gap-2 ${LABEL}`}>
      {label} <strong className="font-mono text-cyan-300">{value}</strong>
    </span>
    <input
      type="range"
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="mt-1.5 block w-full accent-cyan-400"
      {...range}
    />
  </label>
);

// A row of buttons where exactly one is selected (radio buttons underneath)
export const Choice = ({ label, name, options, value, onChange, note }) => (
  <div className="min-w-0" title={note}>
    <span id={`${name}-label`} className={`block ${LABEL}`}>
      {label}
    </span>
    <div
      role="radiogroup"
      aria-labelledby={`${name}-label`}
      className="mt-1 grid auto-cols-fr grid-flow-col gap-0.5 rounded-lg bg-slate-950/60 p-0.5 ring-1 ring-white/10"
    >
      {options.map((option) => (
        <label
          key={option.id}
          className={`cursor-pointer rounded-md px-2 py-1 text-center text-xs font-semibold whitespace-nowrap ring-cyan-300 has-[:focus-visible]:ring-2 ${
            value === option.id
              ? "bg-cyan-400 text-slate-950"
              : "text-slate-300 hover:bg-white/10"
          }`}
        >
          <input
            type="radio"
            name={name}
            checked={value === option.id}
            onChange={() => onChange(option.id)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </div>
  </div>
);

// PLAIN ENGLISH: turns tool names and results into sentences
const ACTIONS = {
  check_derivative: () => "check the derivative",
  evaluate_expression: (args) => `calculate the value at x = ${args?.x}`,
  get_rubric: () => "look up the grading rules",
  submit_answer: () => "send its final answer",
};
const describeAction = (tool, args) =>
  Object.hasOwn(ACTIONS, tool) ? ACTIONS[tool](args) : `use "${tool}"`;

// The call as a programmer would write it: check_derivative(expression="x^2", ...)
const formatCall = (tool, args) => {
  const inputs = Object.entries(args ?? {}).map(
    ([name, value]) => `${name}=${JSON.stringify(value)}`
  );
  return `${tool}(${inputs.join(", ")})`;
};

const RESULTS = {
  check_derivative: (output) =>
    output.isCorrect ? "Match verified" : "No match, the student's answer is wrong",
  evaluate_expression: (output) => Number(output.value.toPrecision(6)),
  get_rubric: (output) => output.rule,
};
// A new tool has no sentence here yet, so show its result as it is
const describeResult = (tool, output) =>
  Object.hasOwn(RESULTS, tool) ? RESULTS[tool](output) : JSON.stringify(output);

// Why the AI asks for each tool, and what your decision changes
const TOOL_GUIDE = {
  check_derivative: {
    why: "The rules forbid it to judge a derivative itself, so it asks our code for a real check.",
    approve: "mathjs checks it in your browser, and the AI receives isCorrect: true or false.",
    deny: 'No check runs, so our code will reject any "correct" or "incorrect" verdict.',
  },
  evaluate_expression: {
    why: "A model can make arithmetic mistakes, so it asks our code for the exact value.",
    approve: "mathjs calculates the value in your browser, and the AI receives the number.",
    deny: "Nothing is calculated. The AI receives your reason and must choose another action.",
  },
  get_rubric: {
    why: "The grading rules exist only in this app. The AI cannot know them and must not guess.",
    approve: "Our code looks up this section, and the AI receives the rule text.",
    deny: "The AI does not see the rule. It receives your reason instead.",
  },
  submit_answer: {
    why: "It thinks it is finished, and this tool is the only way it can reply to the student.",
    approve: "Our code checks the verdict against the last real check. If it passes, the run ends.",
    deny: "The answer is not shown. The AI receives your reason and must improve it, which costs a step.",
  },
};
// A tool that was added to tools.js, but has no guide here
const NEW_TOOL = {
  why: "Its description in tools.js fits the question.",
  approve: "Your function in tools.js runs in your browser, and the AI receives the result.",
  deny: "Nothing runs. The AI receives your reason and must choose another action.",
};
const UNKNOWN_TOOL = {
  why: "This app does not have a tool with that name.",
  approve: "Our code returns an error, and the AI can read it and correct itself.",
  deny: "Nothing runs. The AI receives your reason.",
};

// HUMAN-IN-THE-LOOP: nothing runs until the student decides
export const ApprovalPanel = ({ call, step, maxSteps, onDecide, onStop }) => {
  const [reason, setReason] = useState("");
  const panelRef = useRef(null);
  const hasReason = reason.trim() !== "";
  const guide = Object.hasOwn(TOOL_GUIDE, call.name)
    ? TOOL_GUIDE[call.name]
    : TOOL_NAMES.includes(call.name)
      ? NEW_TOOL
      : UNKNOWN_TOOL;

  // Bring the card into view and move the keyboard here
  useEffect(() => {
    panelRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    panelRef.current.focus({ preventScroll: true });
  }, []);

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      aria-label="What is happening right now"
      className="scroll-mt-28 rounded-2xl bg-slate-950/60 p-4 text-sm ring-2 ring-cyan-400 outline-none"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="font-semibold text-white">
          <Icon name="pause" /> What is happening right now
        </h3>
        <p className="text-xs text-slate-400">
          Paused in step {step} of {maxSteps}. Nothing runs until you decide.
        </p>
      </div>

      <dl className="mt-2.5 grid gap-x-5 gap-y-2 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <dt className="sr-only">Action requested</dt>
          <dd>
            <code className="block max-h-20 overflow-y-auto rounded-lg bg-slate-950/70 px-3 py-1.5 font-mono text-xs break-words text-cyan-200">
              {formatCall(call.name, call.args)}
            </code>
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="inline font-semibold text-slate-200">Why the AI asked: </dt>
          <dd className="inline text-slate-300">
            it wants to {describeAction(call.name, call.args)}. {guide.why} It can only
            ask. Our JavaScript does the work.
          </dd>
        </div>
        <div>
          <dt className="inline font-semibold text-cyan-300">If you approve: </dt>
          <dd className="inline text-slate-300">{guide.approve}</dd>
        </div>
        <div>
          <dt className="inline font-semibold text-amber-300">If you deny: </dt>
          <dd className="inline text-slate-300">{guide.deny}</dd>
        </div>
      </dl>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onDecide({ approved: false, reason: reason.trim() });
        }}
        className="mt-3 flex flex-wrap items-stretch gap-2"
      >
        {/* Loses its strong color while a reason is typed, to avoid a wrong click */}
        <button
          type="button"
          onClick={() => onDecide({ approved: true })}
          className={`rounded-lg px-4 py-2 font-semibold ring-1 ring-cyan-400 ${
            hasReason
              ? "text-cyan-200 hover:bg-cyan-400/10"
              : "bg-cyan-400 text-slate-950 hover:bg-cyan-300"
          }`}
        >
          <Icon name="check" /> Approve & Run
        </button>
        <div className="flex min-w-0 flex-1 basis-72 overflow-hidden rounded-lg ring-1 ring-white/20 focus-within:ring-2 focus-within:ring-cyan-400">
          <input
            aria-label="Reason for denying: what should the AI do instead?"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="To deny, type a reason"
            className="min-w-0 flex-1 bg-slate-950/70 px-3 py-1 outline-none placeholder:text-slate-500"
          />
          <button
            disabled={!hasReason}
            title={hasReason ? undefined : "Type a reason first"}
            className="bg-amber-400 px-4 font-semibold text-slate-950 hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-300"
          >
            <Icon name="cross" /> Deny & Steer
          </button>
        </div>
        <button
          type="button"
          onClick={onStop}
          className="rounded-lg px-4 py-2 font-semibold text-red-200 ring-1 ring-red-400/70 hover:bg-red-500/20"
        >
          <Icon name="stop" /> Stop
        </button>
      </form>
      {hasReason && (
        <p className="mt-1.5 text-xs font-semibold text-amber-300">
          You typed a reason. Approve & Run will not send it. Deny & Steer will.
        </p>
      )}
    </section>
  );
};

// RUN SUMMARY: four numbers for the current run
const Kpi = ({ label, value, caption }) => (
  <div className="min-w-0 px-4">
    <div className={LABEL}>{label}</div>
    <div className="font-mono text-lg leading-tight font-semibold text-white">{value}</div>
    <div className="truncate text-xs text-slate-400" title={caption}>
      {caption}
    </div>
  </div>
);

export const RunBudget = ({ stepsUsed, maxSteps, isTrimmed, totals, elapsedMs }) => (
  <section
    aria-label="Run summary"
    className="-mx-4 grid grid-cols-2 gap-y-3 sm:grid-cols-4 sm:divide-x sm:divide-white/10"
  >
    <Kpi
      label="Steps used"
      value={`${stepsUsed} / ${maxSteps}`}
      caption="1 step = 1 request"
    />
    <Kpi
      label="Input tokens"
      value={count(totals.input)}
      caption={isTrimmed ? "Recent history only" : "History is re-sent"}
    />
    <Kpi
      label="Output tokens"
      value={count(totals.output)}
      caption={
        totals.output === undefined
          ? "Reply + hidden thinking"
          : `${count(totals.thinking)} are thinking`
      }
    />
    <Kpi
      label="AI time"
      value={seconds(totals.modelMs)}
      caption={`Whole run: ${seconds(elapsedMs)}`}
    />
  </section>
);

// COMPARE WITH LAST RUN: did the knob you changed really change anything?
const KNOBS = [
  { key: "model", label: "Model" },
  { key: "thinkingLevel", label: "Thinking" },
  { key: "maxOutputTokens", label: "Max output tokens" },
  { key: "maxSteps", label: "Max steps" },
  { key: "memory", label: "Memory" },
  { key: "approval", label: "Approval", show: (on) => (on ? "on" : "off") },
];

const METRICS = [
  { key: "steps", label: "steps", show: count, change: signed },
  { key: "input", label: "input", show: count, change: signed },
  { key: "output", label: "output", show: count, change: signed },
  {
    key: "modelMs",
    label: "AI time",
    show: seconds,
    // Rounded first, so 2.04s and 2.01s count as the same
    round: (ms) => Math.round(ms / 100) * 100,
    change: (ms) => `${ms > 0 ? "+" : ""}${seconds(ms)}`,
  },
];

const Chip = ({ isStrong, children, ...rest }) => (
  <span
    className={`rounded px-1.5 py-0.5 whitespace-nowrap ${
      isStrong ? "bg-cyan-400/15 font-semibold text-cyan-100" : "bg-white/5 text-slate-400"
    }`}
    {...rest}
  >
    {children}
  </span>
);

// runs = finished runs, newest first
export const CompareBadge = ({ runs, isRunning }) => {
  const current = isRunning ? null : runs[0];
  const previous = isRunning ? runs[0] : runs[1];
  let body;

  if (!current || !previous) {
    body = (
      <span className="text-slate-400">
        {isRunning && previous
          ? "appears when this run finishes."
          : "run twice and change one knob in between."}
      </span>
    );
  } else {
    const changed = KNOBS.filter((knob) => current[knob.key] !== previous[knob.key]);
    const isNewQuestion = current.question !== previous.question;
    const unfinished = [current, previous].find((run) => run.outcome !== "answered");
    // A warning appears only when the comparison is not a fair test
    let warning = null;
    if (isNewQuestion) {
      warning = "The question changed too: not a fair test.";
    } else if (unfinished) {
      warning = `A run ended with "${unfinished.outcome}": not a fair test.`;
    } else if (changed.length === 0) {
      warning = "Same settings: this is the normal variation between runs.";
    }

    body = (
      <>
        {changed.length === 0 && !isNewQuestion && <Chip>nothing changed</Chip>}
        {isNewQuestion && <Chip isStrong>new question</Chip>}
        {changed.map(({ key, label, show = String }) => (
          <Chip key={key} isStrong>
            {label}: {show(previous[key])} → {show(current[key])}
          </Chip>
        ))}
        <span aria-hidden="true" className="text-slate-500">
          gave
        </span>
        {METRICS.map(({ key, label, show, change, round = (value) => value }) => {
          const before = previous[key];
          const now = current[key];
          if (before === undefined || now === undefined) {
            return <Chip key={key}>{label}: not reported</Chip>;
          }
          const difference = round(now) - round(before);
          return (
            <Chip
              key={key}
              isStrong={difference !== 0}
              title={`${label}: ${show(before)} → ${show(now)}`}
            >
              {label} {difference === 0 ? "same" : change(difference)}
            </Chip>
          );
        })}
        {warning && <span className="text-amber-200">{warning}</span>}
      </>
    );
  }

  return (
    <p
      aria-label="Compare with last run"
      title="Models vary a little between identical runs, so repeat a run before you decide. Point at a number to see before and after."
      className="flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-xl bg-white/5 px-4 py-2 text-xs"
    >
      <strong className="mr-1 font-semibold text-slate-200">Compare with last run</strong>
      {body}
    </p>
  );
};

// TIMELINE: one entry per step. Each line says WHO did it
const LANES = {
  app: {
    label: "App sent",
    style: "text-slate-400",
    help: "what our loop put in the request. The memory stack shows the same request layer by layer.",
  },
  ai: {
    label: "AI decided",
    style: "text-cyan-300",
    help: "the only part done by the model. It returns a tool name and inputs, nothing more. Its output tokens include hidden thinking, which is sent back as input on later steps.",
  },
  human: {
    label: "You decided",
    style: "text-slate-400",
    help: "appears with step-by-step approval. The loop waits until you approve or deny.",
  },
  js: {
    label: "JS ran",
    style: "text-slate-400",
    help: "our function (tools.js) runs in your browser. No AI is involved and no tokens are used.",
  },
  verify: {
    label: "Verified",
    style: "text-slate-400",
    help: "our code checks the AI's reply, for example the final verdict against the real check, before accepting it.",
  },
};

const NOTES = [
  "in / out: the input and output tokens of this one step. The output includes the hidden thinking tokens. The memory stack explains the input.",
  "finish: why the model stopped writing. It is shown only when the reply was cut off (MAX_TOKENS) or ended in another unusual way.",
];

// isProblem: a denial or an error. Only these lines get a warning color
const Lane = ({ lane, isProblem, children }) => {
  const { label, style } = LANES[lane];
  return (
    <div className="mt-1 grid grid-cols-[5rem_minmax(0,1fr)] gap-x-2">
      <span className={`text-[10px] leading-5 font-bold tracking-wider uppercase ${isProblem ? "text-amber-300" : style}`}>
        {label}
      </span>
      <div className="min-w-0 break-words text-[13px] leading-5 text-slate-200">{children}</div>
    </div>
  );
};

const laneOf = ({ type, tool }) => {
  if (type === "approved" || type === "denied") return "human";
  if (type === "result") return "js";
  if (type === "accepted") return "verify";
  // An error: from our checks of the reply, or from a tool that failed
  return tool === "none" || tool === "submit_answer" ? "verify" : "js";
};

const describeEvent = ({ type, tool, data }) => {
  switch (type) {
    case "approved":
      return "You approved this call.";
    case "denied":
      return `You denied this call: "${data}". The tool did not run, and the AI receives your reason.`;
    case "result":
      return `${tool} ran in your browser. Result: ${describeResult(tool, data)}`;
    case "accepted":
      return data.verdict === "not_graded"
        ? "Nothing was graded, so there is no verdict to check. Answer accepted, the run ends."
        : `The verdict "${data.verdict}" matches the last real check. Answer accepted, the run ends.`;
    default: {
      // Errors can be long. Show the first line, the rest is in the raw JSON
      const reason = data.replace("Rejected: ", "").split("\n")[0];
      if (tool === "none") {
        return data.includes("cut off")
          ? "The reply was cut off by Max output tokens before it named a tool, so our loop asks again."
          : "The AI chose no tool, so our loop asks again.";
      }
      return tool === "submit_answer"
        ? `Our code rejected the answer: ${reason} The AI must try again.`
        : `${tool} failed: ${reason} The AI receives this error and can correct itself.`;
    }
  }
};

const listSteps = (numbers) =>
  numbers.length === 1
    ? `Step ${numbers[0]}`
    : `Steps ${numbers[0]}-${numbers.at(-1)}`;

// "Sent 3 messages: the question + Step 1."
const describeSent = (step, isTrimmed) => {
  const sent = `Sent ${step.messages} ${step.messages === 1 ? "message" : "messages"}`;
  if (step.step === 1) return `${sent}: only the question. There is no history yet.`;
  const kept = `${sent}: the question + ${listSteps(step.sentSteps)}.`;
  if (!isTrimmed) return kept;
  return step.droppedSteps.length > 0
    ? `${kept} Trimmed: dropped ${listSteps(step.droppedSteps)}.`
    : `${kept} Trimmed: nothing to drop yet.`;
};

// Thought signatures are long unreadable codes, so shorten them
const toJson = (data) =>
  JSON.stringify(
    data,
    (key, value) =>
      key === "thoughtSignature" && typeof value === "string"
        ? `${value.slice(0, 16)}... (${value.length} characters)`
        : value,
    2
  );

const RawJson = ({ title, data }) => (
  <div className="mt-2">
    {title}
    <pre className="mt-1 max-h-64 overflow-y-auto rounded-lg bg-slate-950/70 p-2 whitespace-pre-wrap break-words text-cyan-200">
      {toJson(data)}
    </pre>
  </div>
);

const TimelineStep = ({ step, previous, events, isActive, isPaused, isTrimmed }) => {
  const calls = events.filter((e) => e.type === "call");
  const hasReply = step.modelMs !== undefined;
  let title = isActive ? "Asking the AI what to do next..." : "No reply from the AI";
  if (calls.length === 1) {
    title = `AI chose to ${describeAction(calls[0].tool, calls[0].data)}`;
  } else if (calls.length > 1) {
    title = `AI chose ${calls.length} tools at once`;
  } else if (hasReply) {
    title = "No tool was chosen";
  }

  // "1,064 in · 74 out (47 thinking) · 1.2s"
  let cost = isActive ? "in progress" : "not completed";
  if (hasReply) {
    const tokens = step.usage
      ? `${count(step.usage.input)} in · ${count(step.usage.output)} out (${count(step.usage.thinking)} thinking)`
      : "tokens not reported";
    cost = `${tokens} · ${seconds(step.modelMs)}`;
  }

  const now = step.usage?.input;
  const before = previous?.usage?.input;
  const isCutOff = hasReply && step.finishReason && step.finishReason !== "STOP";

  return (
    <li className="relative animate-fade-in pb-3 pl-9 last:pb-1">
      {/* The rail: a numbered dot, and a line down to the next step */}
      <span
        aria-hidden="true"
        className="absolute top-6 bottom-0 left-[11px] w-px bg-white/10"
      />
      <span
        aria-hidden="true"
        className={`absolute top-0 left-0 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
          isActive
            ? "bg-cyan-400 text-slate-950 motion-safe:animate-pulse"
            : "bg-slate-700 text-slate-100"
        }`}
      >
        {step.step}
      </span>

      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h4 className="text-sm leading-6 font-semibold text-slate-100">
          Step {step.step}: {title}
        </h4>
        <span
          title="Input tokens · output tokens (how many of them were hidden thinking) · time the AI needed"
          className="font-mono text-xs whitespace-nowrap text-slate-400"
        >
          {cost}
        </span>
      </div>

      <Lane lane="app">
        {describeSent(step, isTrimmed)}
        {now !== undefined && before !== undefined && (
          <span className="text-slate-400">
            {" "}
            {now === before ? "Same" : signed(now - before)} input tokens vs. step{" "}
            {previous.step}.
          </span>
        )}
      </Lane>

      <Lane lane="ai">
        {calls.map((call, i) => (
          <code key={i} className="block font-mono text-xs leading-5 break-words text-cyan-200">
            {formatCall(call.tool, call.data)}
          </code>
        ))}
        {!hasReply && (
          <span className="text-slate-400">
            {isActive ? "Waiting for the AI's reply..." : "The run ended before a reply arrived."}
          </span>
        )}
        {isCutOff && (
          <strong className="text-xs text-amber-300">finish: {step.finishReason}</strong>
        )}
      </Lane>

      {events
        .filter((e) => e.type !== "call")
        .map((event, i) => (
          <Lane
            key={i}
            lane={laneOf(event)}
            isProblem={event.type === "denied" || event.type === "error"}
          >
            {describeEvent(event)}
          </Lane>
        ))}
      {isPaused && (
        <Lane lane="human">
          <strong className="font-semibold text-cyan-200">
            Waiting for your decision in the card above. Nothing has run yet.
          </strong>
        </Lane>
      )}

      <details className="mt-1 text-xs text-slate-400">
        <summary className="cursor-pointer hover:text-cyan-300">Show raw JSON</summary>
        <RawJson
          title={`App sent: contents (${step.messages} ${
            step.messages === 1 ? "message" : "messages"
          }). The rules and tool descriptions are sent with them on every step.`}
          data={step.contents}
        />
        {hasReply && (
          <RawJson
            title="AI replied: usageMetadata and finishReason"
            data={{ finishReason: step.finishReason, usageMetadata: step.rawUsage }}
          />
        )}
        {events.map((event, i) => (
          <RawJson
            key={i}
            title={`${LANES[event.type === "call" ? "ai" : laneOf(event)].label}: ${event.type} ${event.tool}`}
            data={event.data ?? null}
          />
        ))}
      </details>
    </li>
  );
};

export const Timeline = ({ steps, events, isRunning, isPaused, isTrimmed }) => {
  const listRef = useRef(null);

  // The list scrolls inside its own panel. Keep the newest step in view
  useEffect(() => {
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [steps, events]);

  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-100">Steps so far</h3>
      {steps.length === 0 && (
        <p className="mt-1 text-sm text-slate-400">
          Each step appears here: what the app sent, what the AI decided, and what our
          JavaScript ran.
        </p>
      )}
      <ol
        ref={listRef}
        tabIndex={0}
        aria-label="Execution timeline"
        className="mt-3 max-h-96 overflow-y-auto pr-1"
      >
        {steps.map((step, i) => {
          const isActive = isRunning && i === steps.length - 1;
          return (
            <TimelineStep
              key={step.step}
              step={step}
              previous={steps[i - 1]}
              events={events.filter((e) => e.step === step.step)}
              isActive={isActive}
              isPaused={isActive && isPaused}
              isTrimmed={isTrimmed}
            />
          );
        })}
      </ol>
      <details className="text-xs text-slate-400">
        <summary className="cursor-pointer hover:text-cyan-300">
          What do the labels and numbers mean?
        </summary>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          {Object.values(LANES).map((lane) => (
            <li key={lane.label}>
              <strong className={lane.style}>{lane.label}:</strong> {lane.help}
            </li>
          ))}
          {NOTES.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </details>
    </div>
  );
};

// RUN HISTORY: closed by default, for a longer look back
export const RunHistory = ({ runs }) => (
  <details>
    <summary className="cursor-pointer text-sm font-semibold text-slate-200 hover:text-cyan-300">
      Run history: your last {runs.length} {runs.length === 1 ? "run" : "runs"}
    </summary>
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-left text-xs whitespace-nowrap text-slate-300">
        <thead className="text-slate-400">
          <tr>
            {[
              "Question", "Model", "Thinking", "Memory", "Approval", "Max out",
              "Steps", "Input", "Output", "of it thinking", "Cached", "AI time", "Ended",
            ].map((title) => (
              <th key={title} className="pr-3 font-normal">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => (
            <tr key={run.id} className="border-t border-white/10">
              <td className="max-w-40 truncate py-1 pr-3" title={run.question}>
                {run.question}
              </td>
              <td className="pr-3">{run.model}</td>
              <td className="pr-3">{run.thinkingLevel}</td>
              <td className="pr-3">{run.memory}</td>
              <td className="pr-3">{run.approval ? "on" : "off"}</td>
              <td className="pr-3">{run.maxOutputTokens}</td>
              <td className="pr-3">
                {run.steps}/{run.maxSteps}
              </td>
              <td className="pr-3">{count(run.input)}</td>
              <td className="pr-3">{count(run.output)}</td>
              <td className="pr-3">{count(run.thinking)}</td>
              <td className="pr-3">{count(run.cached)}</td>
              <td className="pr-3">{seconds(run.modelMs)}</td>
              <td>{run.outcome}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </details>
);
