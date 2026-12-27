# GenAI lab

Four small React demos that call Google Gemini. Switch between them with the bar at the top of the page (`src/DemoSwitcher.jsx`).

| Demo | File | What it teaches |
| --- | --- | --- |
| Adaptive Exam | `src/AdaptiveExam.jsx`, `src/TeamDiscussion.jsx`, `src/teamTalk.js`, `src/useSpeech.js` | Team voice discussion (Web Speech API), structured output with Zod, self-correction, system instructions, using two models |
| Agent Lab | `src/AgentLab.jsx`, `src/AgentPanels.jsx`, `src/MemoryStack.jsx`, `src/StudentLab.jsx`, `src/agentLoop.js`, `src/tools.js` | Agent loop, tools (function calling), verification, token budget, memory, human approval |
| Voice Assistant | `src/App.jsx` | Streaming, cancelling a request, system instructions |
| Model List | `src/ModelAI.jsx` | Calling the REST API with `fetch`, choosing a model |

Your exam is kept when you switch demos. Refreshing the page clears it.

## Run it

Requires Node.js 22.13 or newer.

1. `npm install`
2. Copy `.env.example` to `.env` and paste in your key from <https://aistudio.google.com/app/api-keys>
3. `npm run dev` (restart it whenever `.env` changes)

A brand-new key can return error 401 for about a minute.

## Keep your key safe

This version calls Gemini directly from the browser, so the key is part of the JavaScript that the browser downloads. Run it on localhost only. Do not deploy it, share `dist/`, or run `vite --host` on a shared network.

**In production, the key must move to a backend.** The browser calls your server, and only the server knows the key and calls Gemini. Hiding the key in `.env` is not enough, because Vite copies every `VITE_*` value into the page.

## Key concepts

**Model choice.** Flash-Lite is the fastest and cheapest, Flash is a good default, and Pro is for the hardest reasoning but is slower and usually needs a paid plan. The exam uses Flash-Lite to ask questions and Flash to write the report. Model names change often, so use the Model List demo to see what your key offers.

**System instructions.** The permanent role and rules go in `config.systemInstruction`. The user's changing input goes in `contents`.

**Structured output.** In `AdaptiveExam.jsx`, one Zod schema does two jobs:

1. `z.toJSONSchema(schema)` is sent as `responseJsonSchema`, so Gemini knows which JSON to return.
2. `schema.safeParse(...)` checks the reply before React shows it.

The second step matters because Gemini does not enforce every rule (for example, a minimum text length). A valid shape also does not mean the content is true.

**Self-correction.** If the check fails, `askForJson` sends the error back to the model and lets it try once more. The screen then shows "Reply rejected → corrected". API errors, such as a used-up quota, are not retried.

**Streaming.** In `App.jsx`, `generateContentStream` returns the answer in chunks, and a `for await` loop adds each one to the screen. The Stop button uses an `AbortController`. It stops the request in the browser, but you may still be charged for it.

## The team exam

The exam is for a team around one computer. The math is graded, but the report is about **how the team worked together**.

1. Enter the names (2 to 4 people) and press **Start Team Exam**. The examiner reads the question aloud. **Read aloud** mutes it.
2. Select who is speaking and press **Start listening**. When someone else answers, select their name. The microphone keeps running and starts a new turn for them.
3. Correct words the browser misheard, or delete a turn. Then press **Send team answer**. You can also type for the selected person at any time.

Every turn is stored with its speaker, so the examiner and the coach read a real conversation (`Dana: ...`, `Omer: ...`). The coach also gets the number of turns and words per person. Our code counts them, because models count badly.

Good to know:

- Speech recognition works in Chrome and Edge. Without it, the exam works by typing. Reading aloud works in almost every browser.
- The browser cannot tell voices apart. If you forget to change the speaker, the words go to the wrong person.
- The browser may send your voice to its maker's servers to turn it into text (Chrome sends it to Google). Gemini receives only the text.
- The microphone and the voice stop when you open another demo.

## Workflow or agent?

| | Adaptive Exam (workflow) | Agent Lab (agent) |
| --- | --- | --- |
| Who chooses the next step? | Our code | The model |
| Tools | None | Four JavaScript functions |
| Who checks the math? | The model gives its opinion | `check_derivative` calculates it |
| When does it end? | After 5 answers, or earlier if the model decides | When an answer is accepted, or when the step limit is reached |

The agent loop in `src/agentLoop.js` repeats three actions:

1. **Decide:** the model asks for a tool by name. It never runs code itself.
2. **Act:** our code checks the inputs with Zod and runs the function.
3. **Observe:** the result, or the error, goes back to the model.

The model finishes by calling `submit_answer`. Our code rejects a "correct" or "incorrect" verdict that does not match the last `check_derivative` result, and the model must try again.

### The screen

The Agent Lab has four numbered parts. Follow them in order:

1. **Configure & Ask:** the question, **Run Agent**, Human-in-the-Loop, Memory and Thinking level. The model and the limits are under **More settings**.
2. **Live Execution Loop:** where the agent is now, what it did in every step, and what it cost.
3. **Live Memory Stack & KV-Cache Growth:** what is inside the prompt, and how it changed.
4. **Hands-On & Multi-Agent Preview:** two coding tasks, and a picture of how a Solver and a Verifier agent could share the work.

Cyan marks what is active or new. Amber and red appear only for warnings, denials and errors.

Every step goes through the same phases: **Asking AI**, **AI Chose Tool**, **Waiting for Approval** (when Human-in-the-Loop is on), **Running JS Tool** and **Result Returned to AI**.

### Control the agent

An agent that gives the right answer can still be too slow, too expensive or unsafe. The Agent Lab lets you manage this yourself:

| Control | What it does | The trade-off |
| --- | --- | --- |
| Max steps (2 to 6) | Stops the loop after this many model calls | Too low: no answer. Too high: a stuck agent wastes your budget |
| Memory | Full sends every past step again. Trimmed sends the rules, the question and only the last step | Trimmed steps are smaller, but the agent can forget and repeat work |
| Step-by-step approval (Human-in-the-Loop) | The switch in part 1. The loop pauses before every tool call, including the final answer, so you can inspect, approve or steer | Safer, but slower |

While it runs, the status line always says what is happening and whether you need to act.

When the loop is paused, the **What is happening right now** card appears under the status line. It shows the action the AI requested, for example `check_derivative(expression="...", studentAnswer="...")`, why it asked, and what happens if you approve or deny. Then you choose:

- **Approve & Run:** our JavaScript runs the tool and the result goes back to the AI.
- **Deny & Steer:** type a reason first. The tool does not run. The AI receives your reason and must change its plan. This uses up the step.
- **Stop:** ends the whole run without an answer.

What the numbers in the run summary mean:

- **AI time** is only the time Gemini needed. "Whole run" also includes your decisions and the short pauses that make each loop phase visible (`HOLD_MS` in `AgentLab.jsx`).
- **Input tokens** are everything we send: rules, tool schemas, question and memory. **Output tokens** are what the model writes, including its hidden thinking.
- "-" or "not reported" means that Gemini did not report a number, for example because the request was stopped. It does not mean that the request was free.

### Model parameters

| Parameter | What it does | Try this |
| --- | --- | --- |
| Model | `gemini-3.5-flash-lite` is built for speed and low cost. `gemini-3.8-flash` is stronger and thinks more by default | Run Example 2 on both and compare the time, tokens and result |
| Thinking level (low, medium, high) | How long the model reasons, hidden, before each decision. Sent as `thinkingConfig.thinkingLevel` | Run Example 2 at low, then at high. Output tokens and AI time go up. Was the answer better? |
| Max output (256 to 4096 tokens) | Limits what the model may write in one step: the visible reply and the hidden thinking together | Set it to 256 with thinking on high and look for `finish: MAX_TOKENS` in the timeline |

If a reply is often cut off, raise the output limit or lower the thinking level: thinking uses part of the limit.

**Compare with last run.** After every run, the strip under the numbers in part 2 compares it with the run before: which knob you changed, and the difference in steps, input tokens, output tokens and AI time, for example `Thinking: low → high` gave `input +310`. Point at a number to see the values before and after. An amber note appears when the test is not fair, for example because the question changed too or a run did not finish. Change one knob at a time. Models vary a little between identical runs, so repeat a run before you decide.

**Where are Temperature and Top-P?** You will meet these two knobs in many tutorials and in other AI products. Temperature sets how random each word choice is, and Top-P cuts off unlikely words. Google's documentation says that these two models ignore both, and that newer models may return an error, so this lab has no controls for them and does not send them. For predictable results, write clear rules in the system instruction and check the output in code, as this lab does.

### Read the memory stack

The model remembers nothing between steps. Its memory is only the prompt we send, and part 3 shows that prompt.

**Growth.** One bar per step. Gray was already in the previous prompt, cyan is new, and a dashed outline was dropped (Trimmed memory only). Click a bar to look inside that step. The newest step follows the run live.

**Inside the prompt.** Four layers, each with its tokens and the change since the previous step:

| Layer | What it is | How it changes |
| --- | --- | --- |
| System rules & tool schemas | The instruction and the tool descriptions | Never. Sent again in every step |
| User question | Your question | Fixed for one run |
| Past steps & tool results | The earlier tool calls and their results | Full: grows every step. Trimmed: old steps are listed as dropped |
| Hidden thinking tokens | The thinking of the past steps, which travels back inside their "thought signatures" | Grows with the thinking level. This is why thinking is paid twice: once as output, then again as input |

The four layers add up to the input tokens of the step.

How the numbers are found:

- Gemini reports only the total input of a step, so the app splits it. Step 1 has no history, so its input is the fixed prefix (rules + tool schemas + question). In a later step, everything above that is history.
- The question alone is counted by Gemini's free `countTokens` request. A "~" marks our own estimate, shown until that count arrives. Before the first run, the stack shows an estimate for the question you are typing.
- The hidden thinking of a past step is the `thoughtsTokenCount` that Gemini reported for it. In our tests, the input of the next step grew by almost exactly that number plus the tool call and its result.
- Point at the "Prompt in step" line to see the share of the model's input limit (1,048,576 tokens for both models). It is tiny here. The context window is not the problem in this lab. Cost and latency are.

**KV-cache / prefix cache.** `Cached tokens` (`usageMetadata.cachedContentTokenCount`) are input tokens that Gemini reused from an earlier request that began the same way, which can reduce latency and cost. The outline in the bar is the part that is the same as in the previous step. The filled part is what Gemini really reused.

- **Not triggered yet** is what you will normally see here. Google's caching page lists a minimum of 4,096 tokens for `gemini-3.8-flash` and no number for `gemini-3.5-flash-lite`, and our prompts are much shorter. Caching is never guaranteed.
- **Prefix reused** and **Prefix reused and growing** appear when Gemini reports cached tokens.
- Compare Full with Trimmed: dropping an old step changes the middle of the prompt, so only the part up to the question stays the same. Trimming saves tokens, but it can also cost you the cache.

### Read the timeline

Each step has a title, its cost, such as `959 in · 75 out (48 thinking) · 0.6s`, and one line for everyone who acted:

- **App sent:** what our loop put in the request, for example `Sent 3 messages: the question + Step 1.` or `Trimmed: dropped Step 1.`, and the change in input tokens.
- **AI decided:** the tool call the model asked for. `finish: MAX_TOKENS` appears here when the reply was cut off.
- **You decided:** your approval or denial, when step-by-step approval is on.
- **JS ran:** the result of our function, which runs in your browser. No AI is involved.
- **Verified:** our code checking the final verdict against the real check.

**Show raw JSON** under each step has the exact messages that were sent, the `usageMetadata` that came back, and every tool input and result.

### Four challenges

Each one has a **Set it up** button in part 4 of the Agent Lab, under "Four experiments without code".

1. **Run out of steps.** Run Example 4 with a limit of 2 steps. What did you pay for, and what did you get? Find the smallest limit that works.
2. **Full or trimmed memory?** Run Example 4 with full history, then with trimmed memory. Watch the memory stack: which steps were dropped? Compare the input tokens per step and in total. Did the agent forget a value? If it needed more steps, was trimming really cheaper?
3. **Be the supervisor.** Run Example 1 with the pause turned on. Approve `check_derivative`, then deny `submit_answer` with the reason "Name the rule I forgot." How does the next answer change? Then run it again and deny `check_derivative` instead. Can the agent still give a verdict?
4. **What does thinking cost?** Run Example 2 with thinking on low, then on high. Read **Compare with last run** and the Hidden thinking tokens layer: which numbers changed, and was the answer better?

Models do not behave the same way every time, so run each setting two or three times before you decide.

Good to know:

- Each step is one API request, so one question can use up to 6 requests from your quota.
- The agent is told to write plain math without LaTeX, because this page does not draw LaTeX. This is an instruction, not a guarantee.
- On the free tier, Google may use what you send to improve its products. Do not enter personal data.
- `check_derivative` compares values at several points. This is strong evidence, not a proof.
- Many current Google examples use the newer Interactions API. This lab uses `generateContent`, so the code looks different.

**What a real product adds:** a backend that keeps the key secret and limits usage, MCP servers to connect external tools, tracing to record every step, evals to test the agent after each change, and human approval before risky actions.

## Try it yourself

1. Change `SYSTEM_INSTRUCTION` in `App.jsx` and ask the same question again.
2. Add a `hint` field to `ExaminerSchema` and show it under the question.
3. In the Voice Assistant, ask for a long story, then press Stop halfway through.
4. Change `TRIMMED_STEPS` to 2 in `agentLoop.js` and repeat challenge 2. Is it a better balance?
5. **Student Lab Task 1:** add a new tool to `tools.js`, such as `simplify_expression`, and ask a question that needs it. Search for `STUDENT TASK 1`.
6. **Student Lab Task 2:** connect the exam to `check_derivative`. Import `runTool` from `tools.js` and use it in `AdaptiveExam.jsx`, so that derivative questions are graded by a calculation and not by the model's opinion. What should happen with questions that are not derivatives?

---

# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is currently not compatible with SWC. See [this issue](https://github.com/vitejs/vite-plugin-react/issues/428) for tracking the progress.

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
