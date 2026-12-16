import "../index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { EditorPage } from "./EditorPage.jsx";
import { registerDemoTools } from "../webmcp.js";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <EditorPage />
  </StrictMode>,
);

registerDemoTools();
