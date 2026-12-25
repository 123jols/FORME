import { Bodoni_Moda, IBM_Plex_Mono, Instrument_Sans } from "next/font/google";

/* next/font downloads these at build time and serves them from our own origin. */
const instrument = Instrument_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--font-instrument", display: "swap" });
const bodoni = Bodoni_Moda({ subsets: ["latin"], axes: ["opsz"], style: ["normal", "italic"], variable: "--font-bodoni", display: "swap" });
/* No opsz axis means the sturdy small cut. Canvas cannot set the axis, so the poster uses this for small serif text. */
const bodoniText = Bodoni_Moda({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-bodoni-text", display: "swap", preload: false });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-mono", display: "swap" });

/** Put this on <html>: <html className={fontVariables} data-appearance="porcelain">. */
export const fontVariables = `${instrument.variable} ${bodoni.variable} ${bodoniText.variable} ${plexMono.variable}`;
