"use client";
import { useState } from "react";
import { Globe2 } from "lucide-react";

export default function NetworkLookup({ address = "", details = false }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  async function lookup() {
    setBusy(true);
    setResult("");
    try {
      const url = details
        ? "https://ipinfo.io/" +
          (address ? encodeURIComponent(address) + "/" : "") +
          "json"
        : "https://api.ipify.org?format=json";
      const response = await fetch(url, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (typeof data.ip !== "string") throw new Error();
      setResult(
        details
          ? [
              data.ip,
              data.hostname,
              data.city,
              data.region,
              data.country,
              data.org,
            ]
              .filter(Boolean)
              .join(" · ")
          : data.ip,
      );
    } catch {
      setResult(
        "The lookup service is unavailable. You can still copy the terminal command.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="network-lookup">
      <button className="neutral-btn" onClick={lookup} disabled={busy}>
        <Globe2 size={14} />
        {busy
          ? "Looking up…"
          : details
            ? "Look up with IPinfo"
            : "Show my public IP with ipify"}
      </button>
      <output aria-live="polite">{result}</output>
    </section>
  );
}
