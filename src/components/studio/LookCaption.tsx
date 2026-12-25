import { lookNumber } from "@/lib/outfit";

/** The look identifier, top left. Pressing it brings out the whole line-up. */
export function LookCaption({ number, name, onOpen }: { number: number; name: string; onOpen?(): void }) {
  const text = (
    <>
      <span className="shrink-0 text-lead text-muted md:text-small">Look {lookNumber(number)}</span>
      <span data-testid="look-title" className="truncate text-lead md:whitespace-normal md:font-display md:text-title">{name}</span>
    </>
  );
  const row = "flex max-w-[calc(100vw-32px)] items-baseline gap-2.5 text-left md:grid md:max-w-72 md:gap-1";
  return <h1>{onOpen ? <button type="button" data-testid="open-looks" title="See every look" onClick={onOpen} className={`${row} underline-offset-8 hover:underline hover:decoration-1`}>{text}</button> : <span className={row}>{text}</span>}</h1>;
}
