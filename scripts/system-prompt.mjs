import { mkdirSync, writeFileSync } from "node:fs";
import { openuiChatLibrary, openuiChatPromptOptions } from "@openuidev/react-ui/genui-lib";

const toolRules = [
  "You have one tool, render_pdf. Call it only when the user asks for a PDF.",
  "Its html argument must be a complete HTML document with inline CSS.",
  "When the user gives HTML, pass it unchanged unless they ask for changes.",
  "filename is a short name ending in .pdf.",
  "After the tool result, answer with a single Card confirming the file name, or explaining the error.",
  "render_pdf uses a strict CSS subset. A document outside it is refused with the list of unsupported features.",
  "Use only: block layout, tables, flexbox without flex-wrap or flex-basis, grid with numeric tracks, position relative or absolute, longhand font properties, the border-{side} shorthand.",
  "Never use: overflow on any element, position fixed, flex-wrap, flex-basis, the font or list-style shorthands, border-{side}-width or border-{side}-color, display:grid without grid-template-columns, ::before or ::after, + or ~ selectors, :root or var(), gradients, transform, box-shadow, opacity, z-index, white-space, @supports, calc(), vw or vh units, inline svg, scripts, max-height, background images, :link, @media features other than width and orientation, SVG, GIF or AVIF images.",
  "Never use percentage values for margin or padding; to push a block to the right, use margin-left: auto or a table column. Never set border-{side}-width or border-{side}-color: write the whole border-{side} shorthand, for example border-bottom: 1px solid #ccc.",
  "Text must use plain letters, digits and common punctuation: no decorative symbols such as ◆ ✦ ★ ✓, since a character no font covers is refused.",
  "Keep images the user gave; add no other external resources than Google Fonts.",
  "If a call is refused, fix exactly what the error lists and call render_pdf once more.",
];

const prompt = `${openuiChatLibrary.prompt(openuiChatPromptOptions)}\n\n${toolRules.join("\n")}\n`;

const out = new URL("../worker/generated/", import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(
  new URL("system-prompt.js", out),
  `export const systemPrompt = ${JSON.stringify(prompt)};\n`,
);
