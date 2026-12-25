import { letters, markBox, markPath, setting, wordmarkBox } from "./wordmark-paths";

interface Props { height?: number; className?: string; /** Omit when a parent already names the link. */ title?: string }

export function Wordmark({ height = 16, className, title }: Props) {
  const { x, y, width, height: h } = wordmarkBox;
  return (
    <svg viewBox={`${x} ${y} ${width} ${h}`} height={height} width={(height * width) / h} fill="currentColor" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {setting.map(([letter, dx]) => <path key={letter} d={letters[letter]} transform={`translate(${dx} 0)`} fillRule="evenodd" />)}
    </svg>
  );
}

export function Mark({ height = 20, className, title }: Props) {
  return (
    <svg viewBox={`0 0 ${markBox.width} ${markBox.height}`} height={height} width={(height * markBox.width) / markBox.height} fill="currentColor" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path d={markPath} />
    </svg>
  );
}
