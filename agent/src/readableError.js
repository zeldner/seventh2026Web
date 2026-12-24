// The Gemini SDK puts the server's JSON reply in error.message.
// Pull out the human-readable part, or return the message as it is.
export function readableError(error) {
  try {
    return JSON.parse(error.message).error.message;
  } catch {
    return error.message;
  }
}
