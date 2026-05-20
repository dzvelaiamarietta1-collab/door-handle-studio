"use client";

import { useEffect, useState } from "react";
import type { Handle } from "@/data/handles";

export default function ProductGrid({
  handles,
  selectedId,
  onPick,
}: {
  handles: Handle[];
  selectedId: string | null;
  onPick: (h: Handle) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {handles.map((h) => (
        <ProductTile
          key={h.id}
          handle={h}
          selected={selectedId === h.id}
          onPick={() => onPick(h)}
        />
      ))}
    </div>
  );
}

function ProductTile({
  handle,
  selected,
  onPick,
}: {
  handle: Handle;
  selected: boolean;
  onPick: () => void;
}) {
  const [missing, setMissing] = useState(false);

  // Probe the image — if it 404s, show an "empty slot" state.
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => !cancelled && setMissing(false);
    img.onerror = () => !cancelled && setMissing(true);
    img.src = handle.src;
    return () => {
      cancelled = true;
    };
  }, [handle.src]);

  return (
    <button
      type="button"
      onClick={() => !missing && onPick()}
      className={`tile ${selected ? "selected" : ""} ${missing ? "opacity-60 cursor-not-allowed" : ""}`}
      title={missing ? `Add ${handle.src} to /public/handles/` : handle.name}
    >
      {missing ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-[10px] leading-tight text-zinc-500">
          <span className="text-zinc-400">{handle.name}</span>
          <span>add PNG</span>
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={handle.src}
          alt={handle.name}
          className="absolute inset-0 h-full w-full object-contain p-2"
          draggable={false}
        />
      )}
    </button>
  );
}
