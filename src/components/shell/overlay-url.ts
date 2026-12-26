"use client";
/* The wardrobe and the line-up are modes of the studio with their own address, so Back closes them and a refresh reopens them. */
let pushed = false;
export function enterOverlay(url: string, alreadyOpen: boolean) {
  if (alreadyOpen) window.history.replaceState(null, "", url);
  else { window.history.pushState(null, "", url); pushed = true; }
}
export function leaveOverlay() {
  if (pushed) window.history.back(); else window.history.replaceState(null, "", location.pathname);
  pushed = false;
}
