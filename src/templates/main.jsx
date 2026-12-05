import "@openuidev/react-ui/styles/index.css";
import "../main.css";
import "./templates.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { TemplatesPage } from "./TemplatesPage.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <TemplatesPage />
  </StrictMode>,
);
