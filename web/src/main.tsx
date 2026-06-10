import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { applyTheme, getInitialTheme } from "./components/ThemeToggle";
import "./index.css";

// Kayıtlı temayı ilk boyamadan önce uygula (tema sıçramasını/FOUC önler).
applyTheme(getInitialTheme());

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);