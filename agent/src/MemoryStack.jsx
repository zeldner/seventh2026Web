// MODEL MEMORY STACK: what is inside the model's memory in one step.
// The model remembers nothing between steps. Its "memory" is only the request
// we send, so this panel shows that request: how it grows from step to step,
// what is inside it, and how much of it the server could reuse from its cache.
import { useState } from "react";
import { AGENT_INSTRUCTION, TOOL_NAMES } from "./agentLoop.js";

const count = (value) => value?.toLocaleString("en-US") ?? "-"; // "-" = not reported
const signed = (value) => `${value > 0 ? "+" : ""}${count(value)}`; // +134 or -20
const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);
const percent = (part, whole) => (whole ? Math.min(100, ((part ?? 0) / whole) * 100) : 0);
const listSteps = (numbers) =>
  numbers.length === 1 ? `Step ${numbers[0]}` : `Steps ${numbers[0]}-${numbers.at(-1)}`;

// The layers that cost input tokens, in the order they are sent.
// Gray = sent again unchanged, cyan = the memory that changes
const RULES = { label: "System rules & tool schemas", color: "#64748b" };
const QUESTION = { label: "User question", color: "#cbd5e1" };
const PAST = { label: "Past steps & tool results", color: "#22d3ee" };
const THINKING = { label: "Hidden thinking tokens", color: "#0e7490" };

const BOX = "rounded-xl bg-slate-950/60 ring-1 ring-white/10";

// Gemini reports only the total input of a step. We can still split it:
// - Step 1 has no history, so its input is the fixed prefix (rules + tools + question).
// - In a later step, everything above the prefix is history.
// - The newest past step is the only part of the history not measured before,
//   so its size is the history minus the steps we already know.
const readMemory = (steps, questionTokens) => {
  const prefix = steps[0]?.usage?.input;
  const question =
    prefix === undefined ? questionTokens.count : Math.min(questionTokens.count, prefix);
  const sizes = {}; // step number -> the input tokens this step adds when it is re-sent
  const thinkingOf = (number) => steps[number - 1]?.usage?.thinking ?? 0;

  return steps.map((step, i) => {
    const sent = step.sentSteps;
    const input = step.usage?.input;
    const before = steps[i - 1]?.usage?.input;
    // Steps that were still in the previous prompt, but are gone now
    const lost = step.droppedSteps.filter((n) => steps[i - 1]?.sentSteps.includes(n));
    // Hidden thinking of the past steps travels back inside their "thought signatures"
    const carried = sum(sent.map(thinkingOf));
    const memory = {
      step: step.step,
      sent,
      dropped: step.droppedSteps,
      lost,
      input,
      before,
      question,
      rules: prefix === undefined ? undefined : prefix - question,
      thinking: carried,
      wrote: step.usage?.thinking ?? 0, // Thinking tokens written in this step
      cached: step.usage?.cached,
      isMeasured: step.usage !== undefined, // false while we wait for the AI
      // A cache works only from the first token on. When a step in the middle is
      // dropped, the prompts are the same only up to the end of the question
      repeated: lost.length > 0 ? prefix : before,
    };
    if (input !== undefined && prefix !== undefined) {
      const history = Math.max(0, input - prefix);
      const unknown = sent.filter((n) => !(n in sizes));
      if (unknown.length === 1) {
        const known = sum(sent.filter((n) => n in sizes).map((n) => sizes[n]));
        sizes[unknown[0]] = Math.max(0, history - known);
      }
      memory.thinking = Math.min(carried, history);
      memory.past = history - memory.thinking;
      // What changed since the previous prompt = tokens added - tokens dropped
      if (before !== undefined) {
        memory.change = input - before;
        memory.added = lost.length > 0 ? (sizes[step.step - 1] ?? 0) : Math.max(0, memory.change);
        memory.removed = Math.max(0, memory.added - memory.change);
      }
    }
    // A past step without its own thinking = the tool call and its result
    memory.sizeOf = Object.fromEntries(
      Object.entries(sizes).map(([n, size]) => [n, Math.max(0, size - thinkingOf(n))])
    );
    return memory;
  });
};

// GROWTH: one bar per step. Gray = was in the previous prompt too, cyan = new
const Growth = ({ memory, number, onSelect }) => {
  const longest = Math.max(1, ...memory.map((m) => (m.input ?? 0) + (m.removed ?? 0)));
  return (
    <div role="group" aria-label="Show the memory of step" className={`p-2 ${BOX}`}>
      {memory.length === 0 && (
        <p className="p-2 text-sm text-slate-400">
          Run the agent: every step adds a bar here, so you can watch the prompt grow.
        </p>
      )}
      {memory.map((m) => {
        const added = m.before === undefined ? 0 : (m.added ?? 0);
        return (
          <button
            key={m.step}
            onClick={() => onSelect(m.step)}
            aria-pressed={m.step === number}
            className={`grid w-full grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg px-2 py-1.5 text-left text-xs ${
              m.step === number ? "bg-white/10" : "hover:bg-white/5"
            }`}
          >
            <span className="font-semibold text-slate-200">Step {m.step}</span>
            <span aria-hidden="true" className="flex h-3 gap-px">
              <span
                className="rounded-sm bg-slate-500 transition-[width] duration-500"
                style={{ width: `${percent((m.input ?? 0) - added, longest)}%` }}
              />
              <span
                className="rounded-sm bg-cyan-400 transition-[width] duration-500"
                style={{ width: `${percent(added, longest)}%` }}
              />
              {m.removed > 0 && (
                <span
                  className="rounded-sm border border-dashed border-slate-400"
                  style={{ width: `${percent(m.removed, longest)}%` }}
                />
              )}
            </span>
            <span className="text-right font-mono text-slate-300">
              {m.isMeasured ? count(m.input) : "counting..."}
              <strong className="ml-2 inline-block min-w-12 font-semibold text-cyan-200">
                {m.change === undefined ? "" : signed(m.change)}
              </strong>
            </span>
          </button>
        );
      })}
      {memory.length > 1 && (
        <p className="flex flex-wrap gap-x-4 px-2 pt-1 text-xs text-slate-400">
          <span>
            <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-slate-500" />
            sent before
          </span>
          <span>
            <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-cyan-400" />
            new in this step
          </span>
          {memory.some((m) => m.removed > 0) && (
            <span>
              <span className="mr-1 inline-block h-2 w-2 rounded-sm border border-dashed border-slate-400" />
              dropped
            </span>
          )}
        </p>
      )}
    </div>
  );
};

// One layer of the prompt. change = the difference to the previous step
const Layer = ({ color, label, value, change, children }) => (
  <li className="flex gap-3 px-3 py-2">
    <span
      aria-hidden="true"
      className="w-1 shrink-0 rounded-full"
      style={{ backgroundColor: color }}
    />
    <div className="min-w-0 flex-1 text-xs text-slate-400">
      <p className="flex items-baseline justify-between gap-3 text-sm font-medium text-slate-100">
        {label}
        <span className="font-mono whitespace-nowrap">
          {value}
          <span
            className={`ml-2 inline-block min-w-12 text-right text-xs ${
              change ? "text-cyan-200" : "text-slate-400"
            }`}
          >
            {change === undefined ? "" : change === 0 ? "same" : signed(change)}
          </span>
        </span>
      </p>
      {children}
    </div>
  </li>
);

const Pill = ({ isGone, children }) => (
  <span
    className={`rounded px-1.5 py-0.5 font-mono text-[11px] break-all ${
      isGone
        ? "border border-dashed border-slate-500 text-slate-400"
        : "bg-cyan-400/10 text-cyan-100"
    }`}
  >
    {children}
  </span>
);

// KV-CACHE: is the repeated beginning of the prompt really reused?
const describeCache = (shown, previous, model) => {
  if (shown.step === 0) {
    return { label: "Nothing sent yet", text: "The first request has nothing to reuse." };
  }
  if (!shown.isMeasured) return { label: "Counting...", text: "Waiting for Gemini's report." };
  if (shown.cached > 0) {
    const growth = shown.cached - (previous?.cached ?? 0);
    const isGrowing = previous?.cached > 0 && growth > 0;
    return {
      isReused: true,
      label: isGrowing ? `Prefix reused and growing (${signed(growth)})` : "Prefix reused",
      text: "The server did not process these tokens again, which can save time and money.",
    };
  }
  const { id, cacheMinimum } = model;
  let text = `Google lists no minimum length for ${id}, and caching is never guaranteed. Our prompt is short.`;
  if (cacheMinimum && shown.input < cacheMinimum) {
    text = `This prompt is too short: ${id} can cache prompts from ${count(cacheMinimum)} tokens.`;
  } else if (cacheMinimum) {
    text = "The prompt is long enough, but caching is never guaranteed.";
  }
  return { label: "Not triggered yet", text };
};

const CacheStatus = ({ shown, previous, model }) => {
  const { isReused, label, text } = describeCache(shown, previous, model);
  return (
    <section
      aria-label="KV-cache status"
      className={`p-3 ${BOX} ${isReused ? "ring-cyan-400" : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          title="KV-cache: the model saves its internal work (keys and values) for a prompt beginning it has already read, so it does not process that beginning again."
          className="text-sm font-semibold text-slate-100"
        >
          KV-cache / prefix cache
        </h3>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            isReused ? "bg-cyan-400 text-slate-950" : "text-slate-300 ring-1 ring-slate-500"
          }`}
        >
          {label}
        </span>
      </div>
      <p className="mt-1 font-mono text-sm text-white">
        Cached tokens: {shown.isMeasured ? count(shown.cached ?? 0) : "-"}
        {shown.input !== undefined && (
          <span className="text-slate-400"> of {count(shown.input)}</span>
        )}
      </p>
      {/* The outline is the part that could be reused, the filling is what really was */}
      <div aria-hidden="true" className="relative mt-2 h-3 overflow-hidden rounded-sm bg-white/5">
        {shown.repeated !== undefined && (
          <span
            className="absolute inset-y-0 left-0 rounded-sm border border-slate-400 transition-[width] duration-500"
            style={{ width: `${percent(shown.repeated, shown.input)}%` }}
          />
        )}
        <span
          className="absolute inset-y-0 left-0 rounded-sm bg-cyan-400 transition-[width] duration-500"
          style={{ width: `${percent(shown.cached, shown.input)}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-slate-400">
        {shown.input !== undefined && shown.repeated !== undefined && (
          <>
            <strong className="font-semibold text-slate-200">
              {count(shown.repeated)} tokens
            </strong>{" "}
            at the start are the same as in step {shown.step - 1}
            {shown.lost.length > 0
              ? ", only up to the question, because an old step was dropped. "
              : ". "}
          </>
        )}
        {text}
      </p>
    </section>
  );
};

// steps:         one item per model call (the request, then its usage)
// calledTools:   step number -> the tool names the AI asked for in that step
// hasEnded:      the run is over, so nothing more will be sent
function MemoryStack({
  steps, calledTools, question, questionTokens, isTrimmed, hasEnded, model,
}) {
  const [pinned, setPinned] = useState(null); // A step the student chose to look at
  const memory = readMemory(steps, questionTokens);
  const number = pinned ?? steps.length;
  const previous = memory[number - 2];
  // Before the first step: a preview of what the first request will hold
  const shown = memory[number - 1] ?? {
    step: 0, sent: [], dropped: [], lost: [], question: questionTokens.count, thinking: 0, wrote: 0,
  };
  const approx = questionTokens.isExact ? "" : "~"; // "~" = our estimate, not Gemini's count
  const waiting = shown.isMeasured === false ? "counting..." : "-";
  const isLast = number === steps.length;
  // The question of this run, also when a new one is already typed
  const sentQuestion = steps[0]?.contents[0].parts[0].text ?? question;
  const nameStep = (n) => `Step ${n}: ${calledTools[n]?.join(" + ") ?? "no tool"}`;
  const changeOf = (key) =>
    shown.isMeasured && previous?.[key] !== undefined && shown[key] !== undefined
      ? shown[key] - previous[key]
      : undefined;

  let headline = "Preview of the first prompt";
  if (shown.step > 0) {
    headline = `Prompt in step ${shown.step}: ${
      shown.input === undefined ? waiting : `${count(shown.input)} tokens`
    }`;
  }
  let growth = null;
  if (shown.change !== undefined) {
    growth = `${signed(shown.change)} tokens vs. step ${shown.step - 1}`;
    if (shown.removed > 0) {
      growth += ` (${count(shown.added)} added, ${count(shown.removed)} dropped)`;
    }
  } else if (shown.step === 1 && shown.isMeasured) {
    growth = "This is the start. There is no history yet";
  }

  return (
    <div className="flex flex-col gap-4">
      <Growth
        memory={memory}
        number={number}
        // The newest step is "live": it keeps following the run
        onSelect={(step) => setPinned(step === steps.length ? null : step)}
      />

      <section aria-label="Inside the prompt">
        <div aria-live="polite">
          <h3
            title={
              shown.input === undefined
                ? undefined
                : `${((shown.input / model.contextLimit) * 100).toFixed(2)}% of the model's ${count(model.contextLimit)}-token limit`
            }
            className="text-sm font-semibold text-slate-100"
          >
            {headline}
          </h3>
          {growth && <p className="text-sm font-semibold text-cyan-200">{growth}</p>}
        </div>

        <div aria-hidden="true" className="mt-2 flex h-4 gap-0.5 overflow-hidden rounded-sm bg-white/5">
          {[
            [RULES, shown.rules], [QUESTION, shown.question],
            [PAST, shown.past], [THINKING, shown.thinking],
          ].map(([layer, tokens]) => (
            <span
              key={layer.label}
              className="transition-[width] duration-500"
              style={{ width: `${percent(tokens, shown.input)}%`, backgroundColor: layer.color }}
            />
          ))}
        </div>

        <ul className={`mt-2 divide-y divide-white/5 ${BOX}`}>
          <Layer
            {...RULES}
            value={shown.rules === undefined ? waiting : `${approx}${count(shown.rules)}`}
            change={changeOf("rules")}
          >
            <details>
              <summary className="cursor-pointer hover:text-cyan-300">
                Our instructions and {TOOL_NAMES.length} tool descriptions. Show them
              </summary>
              <p className="mt-1 whitespace-pre-wrap text-slate-300">
                {AGENT_INSTRUCTION.trim()}
              </p>
              <p className="mt-1 font-mono text-cyan-100">{TOOL_NAMES.join(", ")}</p>
            </details>
          </Layer>

          <Layer
            {...QUESTION}
            value={`${approx}${count(shown.question)}`}
            change={changeOf("question")}
          >
            <p className="truncate" title={sentQuestion}>
              {sentQuestion || "Type a question in part 1"}
            </p>
          </Layer>

          <Layer
            {...PAST}
            value={
              shown.past === undefined ? (shown.sent.length ? waiting : "0") : count(shown.past)
            }
            change={changeOf("past")}
          >
            {shown.sent.length + shown.dropped.length === 0 && "Empty. It fills up after every step."}
            {shown.sent.length > 0 && (
              <p className="mt-1 flex flex-wrap gap-1">
                {shown.sent.map((n) => (
                  <Pill key={n}>
                    {nameStep(n)}
                    {n in shown.sizeOf && ` = ${count(shown.sizeOf[n])}`}
                  </Pill>
                ))}
              </p>
            )}
            {shown.dropped.length > 0 && (
              <p className="mt-1.5 flex flex-wrap items-center gap-1">
                <strong className="font-semibold text-slate-200">
                  Dropped, the AI cannot see it:
                </strong>
                {shown.dropped.map((n) => (
                  <Pill key={n} isGone>
                    {nameStep(n)}
                  </Pill>
                ))}
              </p>
            )}
            {isTrimmed && shown.dropped.length === 0 && (
              <p className="mt-1">Trimmed memory: nothing to drop yet.</p>
            )}
          </Layer>

          <Layer
            {...THINKING}
            value={count(shown.thinking)}
            change={changeOf("thinking")}
          >
            {shown.thinking > 0 &&
              `Written as output in ${listSteps(shown.sent)}, now sent again as input.`}
            {shown.thinking === 0 &&
              (shown.sent.length > 0
                ? "The steps in memory wrote none. Try a higher thinking level."
                : "None in memory yet.")}
            {shown.wrote > 0 &&
              (hasEnded && isLast
                ? ` This step wrote ${count(shown.wrote)} more, but the run ended.`
                : ` This step wrote ${count(shown.wrote)} more for the next prompt.`)}
          </Layer>
        </ul>
      </section>

      <CacheStatus shown={shown} previous={previous} model={model} />
    </div>
  );
}

export default MemoryStack;
