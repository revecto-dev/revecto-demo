import "@openuidev/react-ui/styles/index.css";
import "../main.css";
import "./playground.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PlaygroundPage } from "./PlaygroundPage.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <PlaygroundPage />
  </StrictMode>,
);
