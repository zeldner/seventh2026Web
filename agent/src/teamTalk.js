// The team's conversation as data. One turn = { id, speaker, text, source }
// speaker is an id ("A"), so a team member can be renamed at any time.

export const MAX_MEMBERS = 4;
export const newMember = (index) => {
  const id = "ABCD"[index];
  return { id, name: `Speaker ${id}` };
};

export const nameOf = (team, id) =>
  team.find((member) => member.id === id)?.name.trim() || `Speaker ${id}`;

// Adds a phrase. The same person going on in the same way continues their last turn
export const addPhrase = (turns, { speaker, text, source }) => {
  const last = turns.at(-1);
  if (last?.speaker === speaker && last.source === source) {
    return [...turns.slice(0, -1), { ...last, text: `${last.text} ${text}`.trim() }];
  }
  return [...turns, { id: crypto.randomUUID(), speaker, text, source }];
};

// What the models read: "Dana: I think it is 2x."
export const toTranscript = (turns, team) =>
  turns.map((turn) => `${nameOf(team, turn.speaker)}: ${turn.text}`).join("\n");

// Who spoke how much? Counted by our code, because models count badly
export const countParticipation = (turns, team) => {
  const people = team.map(({ id }) => {
    const own = turns.filter((turn) => turn.speaker === id);
    const words = own.reduce(
      (sum, turn) => sum + turn.text.split(/\s+/).filter(Boolean).length,
      0
    );
    return { id, name: nameOf(team, id), turns: own.length, words };
  });
  const total = people.reduce((sum, person) => sum + person.words, 0);
  return people.map((person) => ({
    ...person,
    share: total ? Math.round((person.words / total) * 100) : 0,
  }));
};
