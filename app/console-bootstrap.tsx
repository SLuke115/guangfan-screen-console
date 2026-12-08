"use client";

import { useEffect } from "react";

/** Start the DOM controller only after React has hydrated its static markup. */
export default function ConsoleBootstrap({ locale }: { locale: "zh-CN" | "en" }) {
  useEffect(() => {
    document.documentElement.lang = locale;
    // The marker also prevents duplicate initialization under development Strict Mode.
    if (document.querySelector("script[data-cloud-console-bootstrap]")) return;
    const live = document.createElement("script");
    live.src = "/bottle-live.js?v=locale-1";
    live.dataset.cloudConsoleBootstrap = "true";
    const start = () => {
      const script = document.createElement("script");
      script.src = "/cloud-app.js?v=locale-1";
      script.async = true;
      document.body.appendChild(script);
    };
    live.onload = start;
    live.onerror = start;
    document.body.appendChild(live);
  }, [locale]);
  return null;
}
