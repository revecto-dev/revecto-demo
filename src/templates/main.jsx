import "../index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { TemplatesPage } from "./TemplatesPage.jsx";
import { registerDemoTools } from "../webmcp.js";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <TemplatesPage />
  </StrictMode>,
);

registerDemoTools();
