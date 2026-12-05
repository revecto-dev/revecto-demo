import certificate from "../../playground-examples/certificate.html?raw";
import chart from "../../playground-examples/chart.html?raw";
import letter from "../../playground-examples/letter.html?raw";
import multilingual from "../../playground-examples/multilingual.html?raw";
import receipt from "../../playground-examples/receipt.html?raw";
import report from "../../playground-examples/report.html?raw";

/** The editor's examples, in menu order: each docs example's HTML, engine and render options. */
export const EXAMPLES = [
  { name: "receipt", label: "Receipt (Forme)", engine: "forme", options: { paper_size: "A5", tagged: false }, html: receipt },
  { name: "report", label: "Multi-page report (Forme)", engine: "forme", options: { paper_size: "A4" }, html: report },
  { name: "certificate", label: "Certificate (Chromium)", engine: "chromium", options: { landscape: true }, html: certificate },
  { name: "chart", label: "SVG chart (Chromium)", engine: "chromium", html: chart },
  {
    name: "letter",
    label: "Letter (Chromium)",
    engine: "chromium",
    options: { paper_size: "Letter", margin_top: "0.6in", margin_bottom: "0.6in" },
    html: letter,
  },
  { name: "multilingual", label: "Multilingual (Chromium)", engine: "chromium", html: multilingual },
];
