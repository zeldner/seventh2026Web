// The team's side of the exam: who is speaking, the microphone and the transcript
import { useState } from "react";
import Icon from "./Icon.jsx";
import { MAX_MEMBERS, nameOf, newMember } from "./teamTalk.js";
import { canListen } from "./useSpeech.js";

const LABEL = "text-[11px] font-semibold tracking-wider text-slate-400 uppercase";

// Names, and a button to add a member
export const TeamEditor = ({ team, onChange }) => (
  <div className="flex flex-wrap items-end gap-2">
    {team.map((member) => (
      <label key={member.id} className="min-w-0">
        <span className={`block ${LABEL}`}>Speaker {member.id}</span>
        <input
          value={member.name}
          maxLength={30}
          onChange={(e) =>
            onChange(
              team.map((m) => (m.id === member.id ? { ...m, name: e.target.value } : m))
            )
          }
          className="mt-1 w-36 rounded-lg bg-slate-950 px-3 py-1.5 text-sm ring-1 ring-white/15 outline-none focus:ring-2 focus:ring-cyan-400"
        />
      </label>
    ))}
    {team.length < MAX_MEMBERS && (
      <button
        type="button"
        onClick={() => onChange([...team, newMember(team.length)])}
        className="rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-300 ring-1 ring-white/15 hover:bg-white/10"
      >
        Add member
      </button>
    )}
  </div>
);

// Bars with everyone's share of the words
export const Participation = ({ people }) => (
  <ul aria-label="Participation" className="space-y-2">
    {people.map((person) => (
      <li key={person.id} className="text-sm">
        <div className="flex justify-between gap-3">
          <span className="min-w-0 truncate font-semibold text-slate-200">{person.name}</span>
          <span className="whitespace-nowrap text-slate-400">
            {person.turns} {person.turns === 1 ? "turn" : "turns"}, {person.words} words (
            {person.share}%)
          </span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-cyan-400" style={{ width: `${person.share}%` }} />
        </div>
      </li>
    ))}
  </ul>
);

// mic = the result of useMicrophone
export const TeamDiscussion = ({
  team, onTeamChange, speaker, onSpeakerChange, mic, onMicToggle,
  turns, onTurnsChange, onSay, isBusy, onSend,
}) => {
  const [typed, setTyped] = useState("");
  const speakerName = nameOf(team, speaker);
  const hasText = Boolean(
    typed.trim() || mic.interim || turns.some((turn) => turn.text.trim())
  );

  const addTyped = () => {
    if (!typed.trim()) return;
    onSay(typed.trim());
    setTyped("");
  };

  return (
    <section
      aria-label="Team discussion"
      className="rounded-2xl bg-slate-900 p-5 ring-1 ring-white/10"
    >
      <h2 className="text-sm font-semibold text-white">Discuss the answer together</h2>
      <p className="mt-0.5 text-sm text-slate-400">
        Choose who is speaking, then talk. Change the speaker when someone else answers.
      </p>

      <fieldset disabled={isBusy} className="mt-4 min-w-0 disabled:opacity-60">
        <legend className="sr-only">Your team's answer</legend>

        {/* WHO IS SPEAKING: radio buttons. The microphone keeps running on a change */}
        <div className="flex flex-wrap items-center gap-3">
          <div role="radiogroup" aria-label="Who is speaking" className="flex flex-wrap gap-1.5">
            {team.map((member) => (
              <label
                key={member.id}
                className={`max-w-44 cursor-pointer truncate rounded-lg px-3 py-2 text-sm font-semibold ring-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cyan-300 ${
                  member.id === speaker
                    ? "bg-cyan-400/15 text-cyan-100 ring-cyan-400"
                    : "text-slate-300 ring-white/15 hover:bg-white/10"
                }`}
              >
                <input
                  type="radio"
                  name="speaker"
                  checked={member.id === speaker}
                  onChange={() => onSpeakerChange(member.id)}
                  className="sr-only"
                />
                {nameOf(team, member.id)}
              </label>
            ))}
          </div>
          {canListen && (
            <button
              type="button"
              onClick={onMicToggle}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                mic.isListening
                  ? "bg-slate-950 text-cyan-200 ring-2 ring-cyan-400"
                  : "bg-cyan-400 text-slate-950 hover:bg-cyan-300"
              }`}
            >
              <Icon name={mic.isListening ? "stop" : "mic"} />{" "}
              {mic.isListening ? "Stop listening" : "Start listening"}
            </button>
          )}
        </div>

        <p role="status" className="mt-2 text-sm">
          {mic.micError ? (
            <span className="text-red-300">
              <Icon name="alert" /> {mic.micError}
            </span>
          ) : mic.isListening ? (
            <span className="text-cyan-200">
              <span
                aria-hidden="true"
                className="mr-1.5 inline-block h-2 w-2 rounded-full bg-cyan-400 motion-safe:animate-pulse"
              />
              Listening to {speakerName}
            </span>
          ) : (
            <span className="text-slate-400">
              {canListen
                ? "The microphone is off. The browser may send your voice to its maker's servers to turn it into text."
                : "This browser has no speech recognition, so type each person's words below. Chrome and Edge support the microphone."}
            </span>
          )}
        </p>

        {/* THE TRANSCRIPT: speech recognition makes mistakes, so every turn can be edited */}
        <ol
          aria-label="Transcript of this answer"
          className="mt-3 max-h-72 min-h-20 space-y-2 overflow-y-auto rounded-xl bg-slate-950 p-3 ring-1 ring-white/10"
        >
          {turns.length === 0 && !mic.interim && (
            <li className="text-sm text-slate-400">
              Nothing said yet. Explain why, ask each other, and agree on one answer.
            </li>
          )}
          {turns.map((turn, i) => (
            <li key={turn.id} className="flex items-start gap-2 text-sm">
              <strong className="w-24 shrink-0 truncate py-1 text-slate-300">
                {nameOf(team, turn.speaker)}
              </strong>
              <textarea
                aria-label={`Turn ${i + 1}, ${nameOf(team, turn.speaker)}`}
                rows={1}
                value={turn.text}
                onChange={(e) =>
                  onTurnsChange(
                    turns.map((t) => (t.id === turn.id ? { ...t, text: e.target.value } : t))
                  )
                }
                className="field-sizing-content min-w-0 flex-1 resize-none rounded-md bg-transparent px-2 py-1 text-slate-100 outline-none hover:bg-white/5 focus:bg-white/5 focus:ring-1 focus:ring-cyan-400"
              />
              <button
                type="button"
                aria-label={`Delete turn ${i + 1}`}
                onClick={() => onTurnsChange(turns.filter((t) => t.id !== turn.id))}
                className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <Icon name="cross" />
              </button>
            </li>
          ))}
          {mic.interim && (
            <li className="flex gap-2 text-sm text-slate-400">
              <strong className="w-24 shrink-0 truncate">
                {nameOf(team, mic.interim.speaker)}
              </strong>
              <span className="min-w-0 flex-1 px-2 italic">{mic.interim.text}</span>
            </li>
          )}
        </ol>

        {/* TYPING: always available, also when there is no microphone */}
        <div className="mt-3 flex gap-2">
          <textarea
            aria-label={`Type as ${speakerName}`}
            rows={1}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                addTyped();
              }
            }}
            placeholder={`Or type as ${speakerName}, then press Enter`}
            className="field-sizing-content max-h-32 min-h-10 min-w-0 flex-1 resize-none rounded-lg bg-slate-950 px-3 py-2 text-sm ring-1 ring-white/15 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-cyan-400"
          />
          <button
            type="button"
            onClick={addTyped}
            disabled={!typed.trim()}
            className="rounded-lg px-4 text-sm font-semibold text-slate-200 ring-1 ring-white/15 hover:bg-white/10 disabled:opacity-50"
          >
            Add
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <details className="text-sm text-slate-400">
            <summary className="cursor-pointer hover:text-cyan-300">Edit team</summary>
            <div className="mt-2">
              <TeamEditor team={team} onChange={onTeamChange} />
            </div>
          </details>
          <button
            type="button"
            onClick={() => {
              onSend(typed.trim());
              setTyped("");
            }}
            disabled={!hasText}
            className="ml-auto rounded-lg bg-cyan-400 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
          >
            Send team answer
          </button>
        </div>
      </fieldset>
    </section>
  );
};
