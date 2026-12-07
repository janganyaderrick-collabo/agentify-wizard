import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { wizardStore } from "./wizard/store.js";
import "./index.css";

// The agent runtime's actions module (public/site-actions.js) reads the
// wizard's state through this object. Set before the app renders.
window.App = { wizard: wizardStore };

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
