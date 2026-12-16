import "@openuidev/react-ui/styles/index.css";
import "./chat.css";
import "./main.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { registerDemoTools } from "./webmcp.js";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registerDemoTools();
