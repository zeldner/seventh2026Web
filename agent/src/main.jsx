import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import DemoSwitcher from "./DemoSwitcher.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <DemoSwitcher />
  </StrictMode>
);
