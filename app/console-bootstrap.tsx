"use client";

import { useEffect } from "react";

/** Start the DOM controller only after React has hydrated its static markup. */
export default function ConsoleBootstrap() {
  useEffect(() => {
    // The marker also prevents duplicate initialization under development Strict Mode.
    if (document.querySelector("script[data-cloud-console-bootstrap]")) return;
    const live = document.createElement("script");
    live.src = "/bottle-live.js";
    live.dataset.cloudConsoleBootstrap = "true";
    const start = () => {
      const script = document.createElement("script");
      script.src = "/cloud-app.js?v=threegs-catalog-2";
      script.async = true;
      document.body.appendChild(script);
    };
    live.onload = start;
    live.onerror = start;
    document.body.appendChild(live);
  }, []);
  return null;
}
