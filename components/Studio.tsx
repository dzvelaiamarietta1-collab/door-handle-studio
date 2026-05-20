"use client";

import { useCallback, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { HANDLES, type Handle } from "@/data/handles";
import ProductGrid from "./ProductGrid";

const Canvas = dynamic(() => import("./Canvas"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-zinc-500">
      Loading editor…
    </div>
  ),
});

export default function Studio() {
  const [doorSrc, setDoorSrc] = useState<string | null>(null);
  const [handle, setHandle] = useState<Handle | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // bump to force-remount the canvas (used when adding a new handle)
  const [handleKey, setHandleKey] = useState(0);
  const downloadRef = useRef<() => void>(() => {});

  const onUpload = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => setDoorSrc(reader.result as string);
    reader.readAsDataURL(file);
  }, []);

  const onPickHandle = useCallback((h: Handle) => {
    setHandle(h);
    setHandleKey((k) => k + 1); // re-center the new handle on the stage
  }, []);

  const reset = useCallback(() => {
    setDoorSrc(null);
    setHandle(null);
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line bg-panel/60 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-md bg-accent/90" />
            <h1 className="text-lg font-semibold tracking-tight">Door Handle Studio</h1>
          </div>
          <div className="flex items-center gap-2">
            {doorSrc && (
              <button onClick={reset} className="btn btn-ghost">Reset</button>
            )}
            <button
              onClick={() => downloadRef.current()}
              disabled={!doorSrc || !handle}
              className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              Download PNG
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 px-4 py-4 lg:grid-cols-[1fr_320px]">
        {/* Canvas / Uploader */}
        <section className="flex min-h-[60vh] flex-col rounded-xl border border-line bg-panel">
          {!doorSrc ? (
            <Uploader onUpload={onUpload} onClick={() => fileInputRef.current?.click()} />
          ) : (
            <Canvas
              key={handleKey + (handle?.id ?? "none")}
              doorSrc={doorSrc}
              handleSrc={handle?.src ?? null}
              registerDownload={(fn) => (downloadRef.current = fn)}
            />
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && onUpload(e.target.files[0])}
          />
        </section>

        {/* Right rail */}
        <aside className="flex flex-col gap-4">
          <div className="rounded-xl border border-line bg-panel p-4">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-zinc-400">
              1. Your door
            </h2>
            <p className="mb-3 text-xs text-zinc-400">
              Upload a clear photo of your door — straight angle works best.
            </p>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="btn btn-ghost w-full"
            >
              {doorSrc ? "Replace photo" : "Upload door photo"}
            </button>
          </div>

          <div className="rounded-xl border border-line bg-panel p-4">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-zinc-400">
              2. Choose a handle
            </h2>
            <p className="mb-3 text-xs text-zinc-400">
              Tap a handle to place it on the door. You can drag, resize and rotate it.
            </p>
            <ProductGrid
              handles={HANDLES}
              selectedId={handle?.id ?? null}
              onPick={onPickHandle}
            />
          </div>

          <div className="rounded-xl border border-line bg-panel p-4 text-xs text-zinc-400">
            <p className="mb-1 font-semibold text-zinc-300">Tips</p>
            <ul className="list-disc space-y-1 pl-4">
              <li>Drag the handle to move it.</li>
              <li>Use the corner handles to resize.</li>
              <li>Use the top handle to rotate.</li>
              <li>Tap outside the handle to deselect.</li>
            </ul>
          </div>
        </aside>
      </main>

      <footer className="border-t border-line py-3 text-center text-xs text-zinc-500">
        MVP · Built with Next.js + Konva
      </footer>
    </div>
  );
}

function Uploader({
  onUpload,
  onClick,
}: {
  onUpload: (f: File) => void;
  onClick: () => void;
}) {
  const [drag, setDrag] = useState(false);
  return (
    <div
      onClick={onClick}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        const f = e.dataTransfer.files?.[0];
        if (f) onUpload(f);
      }}
      className={`flex flex-1 cursor-pointer flex-col items-center justify-center gap-3 p-8 text-center transition-colors ${
        drag ? "bg-accent/5" : ""
      }`}
    >
      <div className="h-14 w-14 rounded-full border border-line bg-ink/50 grid place-items-center">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>
      </div>
      <div>
        <p className="text-base font-medium">Upload door photo</p>
        <p className="text-sm text-zinc-400">Drag &amp; drop or click to browse</p>
      </div>
    </div>
  );
}
