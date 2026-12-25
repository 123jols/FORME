import type { StageOptions } from "@/three/types";

/** Shown when the browser has no WebGL: a still picture rendered from the same mannequin. */
export function StageFallback({ options }: { options: StageOptions }) {
  const dark = options.scene === null && options.appearance === "carbon";
  return (
    <figure style={{ position: "absolute", inset: 0, margin: 0, display: "grid", placeItems: "center", background: dark ? "#0e0e0f" : "#f7f6f2" }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a plain file that must show even when scripts struggle */}
      <img src="/assets/body/still.webp" alt="Mannequin in a neutral pose" style={{ height: "82%", maxWidth: "90%", objectFit: "contain" }} />
      <figcaption style={{ position: "absolute", bottom: "12%", padding: "0 24px", textAlign: "center", color: dark ? "#c7c3ba" : "#46443f" }}>
        3D is not available in this browser, so the mannequin is a still picture. Your outfits can still be edited and saved.
      </figcaption>
    </figure>
  );
}
