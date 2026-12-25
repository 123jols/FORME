import { iconPaths, type IconName } from "./icon-paths";

/** Decorative: the control around it carries the accessible name. */
export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={name === "more" ? 2 : 1.25} strokeLinecap="square" className={className} aria-hidden>
      <path d={iconPaths[name]} />
    </svg>
  );
}
