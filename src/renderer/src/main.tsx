import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./zod-setup";
import "@fontsource-variable/noto-sans/standard.css";
import "@fontsource-variable/noto-sans-sinhala/standard.css";
import "@fontsource-variable/noto-sans-tamil/standard.css";
import "./index.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
