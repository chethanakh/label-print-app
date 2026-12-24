import { useId, useRef } from "react";

type Action = { label: string; disabled?: boolean; run: () => void };

/** A button that opens a list of less common actions. The browser closes it on Escape or a click outside. */
export function MoreActions({ actions }: { actions: Action[] }) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  return (
    <>
      <button popoverTarget={id} className="ml-auto">
        More printer actions <span aria-hidden>▾</span>
      </button>
      <div
        ref={list}
        id={id}
        popover="auto"
        className="inset-auto mt-1 w-60 rounded-lg border border-slate-300 bg-white p-1 text-sm text-slate-900 shadow-lg [position-area:bottom_span-left]"
      >
        {actions.map(({ label, disabled, run }) => (
          <button
            key={label}
            className="block w-full border-transparent text-left"
            disabled={disabled}
            onClick={() => {
              // Close first: the action may disable or replace this button.
              list.current!.hidePopover();
              run();
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </>
  );
}
