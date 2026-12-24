import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import AdaptiveExam from "./AdaptiveExam.jsx";
// To try another demo: import it here AND render it below instead of <AdaptiveExam />
// import App from "./App.jsx";
// import ModelAI from "./ModelAI.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AdaptiveExam />
  </StrictMode>
);
