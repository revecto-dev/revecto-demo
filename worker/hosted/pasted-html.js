const PAIRED_ELEMENT = /<([a-z][a-z0-9]*)\b[^>]*>[\s\S]*?<\/\1\s*>/i;

/** Whether `message` holds an HTML document or a paired element, not just a mention of a tag. */
export function isPastedHtml(message) {
  return /<!doctype html|<html/i.test(message) || PAIRED_ELEMENT.test(message);
}
