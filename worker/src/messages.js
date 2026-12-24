// Chat messages (redesign spec §6). No I/O: it changes the plan in place; the Durable Object loads and
// saves it.
// ponytail: messages live inside the plan value. Worst case, 500 × 1,000 characters (up to 3 bytes
// each) is at most about 1.5 MB of the 2 MB a Durable Object value may hold; move them to their own rows if
// the limits ever grow. Each version change also sends the whole list to both phones (every 3 s while
// a sheet is open), so a full thread costs about 1 MB per poll that changed.
export const MAX_MESSAGES = 500;

// Adds one message and bumps the version. A retry of a message that already arrived (same sender,
// same clientId) adds nothing and returns false. extra: Catalyst's proposalIds, or the system's fallback flag.
export function addMessage(plan, by, { text, clientId }, { now, newId }, extra = {}) {
  if (plan.messages.some((m) => m.by === by && m.clientId === clientId)) return false;
  plan.messages = [...plan.messages, { id: newId(), by, text, at: now, proposalIds: [], clientId, ...extra }].slice(-MAX_MESSAGES);
  plan.version += 1;
  return true;
}
