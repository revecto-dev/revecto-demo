import { GenUIUserMessage } from "@openuidev/react-ui";

const MAX_CHARS = 280;

/** A user message cut to a few lines, so pasted HTML doesn't fill the screen. */
export function UserMessage({ message }) {
  const { content } = message;
  const cut = typeof content === "string" && content.length > MAX_CHARS;
  return <GenUIUserMessage message={cut ? { ...message, content: `${content.slice(0, MAX_CHARS)}…` } : message} />;
}
