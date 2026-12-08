import "../index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { EditorPage } from "./EditorPage.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <EditorPage />
  </StrictMode>,
);
