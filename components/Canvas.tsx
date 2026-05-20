"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Stage, Layer, Image as KImage, Transformer } from "react-konva";
import useImage from "use-image";
import type Konva from "konva";

type Props = {
  doorSrc: string;
  handleSrc: string | null;
  registerDownload: (fn: () => void) => void;
};

type Fit = { w: number; h: number; x: number; y: number; scale: number };

export default function Canvas({ doorSrc, handleSrc, registerDownload }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const handleRef = useRef<Konva.Image>(null);
  const trRef = useRef<Konva.Transformer>(null);

  const [door] = useImage(doorSrc, "anonymous");
  const [handleImg] = useImage(handleSrc ?? "", "anonymous");

  const [size, setSize] = useState({ w: 0, h: 0 });
  const [initialized, setInitialized] = useState(false);
  const [selected, setSelected] = useState(false);
  const [handleState, setHandleState] = useState({
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
  });

  // Track container size for the stage.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit door inside the stage (contain).
  const doorFit: Fit | null = useMemo(() => {
    if (!door || !size.w || !size.h) return null;
    const s = Math.min(size.w / door.width, size.h / door.height);
    const w = door.width * s;
    const h = door.height * s;
    return { w, h, x: (size.w - w) / 2, y: (size.h - h) / 2, scale: s };
  }, [door, size]);

  // Place handle the first time the image + door fit are available.
  useEffect(() => {
    if (!handleImg || !doorFit || initialized) return;
    const targetHeight = doorFit.h * 0.22;
    const s = targetHeight / handleImg.height;
    setHandleState({
      x: doorFit.x + doorFit.w * 0.82,
      y: doorFit.y + doorFit.h * 0.5,
      scale: s,
      rotation: 0,
    });
    setInitialized(true);
    setSelected(true);
  }, [handleImg, doorFit, initialized]);

  // Attach the Transformer to the handle whenever selection or image changes.
  useEffect(() => {
    const tr = trRef.current;
    const node = handleRef.current;
    if (!tr) return;
    if (selected && node && initialized) {
      tr.nodes([node]);
      tr.getLayer()?.batchDraw();
    } else {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
    }
  }, [selected, initialized, handleImg]);

  // Wire the parent's download button to our exporter.
  useEffect(() => {
    registerDownload(() => {
      const stage = stageRef.current;
      if (!stage || !doorFit || !door) return;

      // Hide selection chrome for a clean export.
      const tr = trRef.current;
      const prevNodes = tr?.nodes() ?? [];
      tr?.nodes([]);
      tr?.getLayer()?.batchDraw();

      // Export only the door region at the door's native resolution.
      const pixelRatio = door.width / doorFit.w;
      const url = stage.toDataURL({
        x: doorFit.x,
        y: doorFit.y,
        width: doorFit.w,
        height: doorFit.h,
        pixelRatio,
        mimeType: "image/png",
      });

      const a = document.createElement("a");
      a.href = url;
      a.download = `door-handle-preview-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();

      // Restore selection.
      if (prevNodes.length && tr) {
        tr.nodes(prevNodes);
        tr.getLayer()?.batchDraw();
      }
    });
  }, [registerDownload, doorFit, door]);

  const deselectOnEmptyArea = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const target = e.target;
    const isStage = target === target.getStage();
    const isDoor = target.attrs?.id === "door";
    if (isStage || isDoor) setSelected(false);
  };

  return (
    <div
      ref={containerRef}
      className="relative flex-1 touch-none select-none overflow-hidden rounded-xl bg-[radial-gradient(ellipse_at_center,#1a1c22_0%,#0e0f12_100%)]"
    >
      {size.w > 0 && size.h > 0 && (
        <Stage
          ref={stageRef}
          width={size.w}
          height={size.h}
          onMouseDown={deselectOnEmptyArea}
          onTouchStart={deselectOnEmptyArea}
        >
          <Layer>
            {door && doorFit && (
              <KImage
                id="door"
                image={door}
                x={doorFit.x}
                y={doorFit.y}
                width={doorFit.w}
                height={doorFit.h}
              />
            )}

            {handleImg && initialized && (
              <>
                <KImage
                  ref={handleRef}
                  id="handle"
                  image={handleImg}
                  x={handleState.x}
                  y={handleState.y}
                  scaleX={handleState.scale}
                  scaleY={handleState.scale}
                  rotation={handleState.rotation}
                  offsetX={handleImg.width / 2}
                  offsetY={handleImg.height / 2}
                  draggable
                  onMouseDown={() => setSelected(true)}
                  onTouchStart={() => setSelected(true)}
                  onTap={() => setSelected(true)}
                  onDragEnd={(e) =>
                    setHandleState((s) => ({
                      ...s,
                      x: e.target.x(),
                      y: e.target.y(),
                    }))
                  }
                  onTransformEnd={(e) => {
                    const node = e.target as Konva.Image;
                    setHandleState({
                      x: node.x(),
                      y: node.y(),
                      scale: node.scaleX(),
                      rotation: node.rotation(),
                    });
                  }}
                />
                <Transformer
                  ref={trRef}
                  rotateEnabled
                  keepRatio
                  enabledAnchors={[
                    "top-left",
                    "top-right",
                    "bottom-left",
                    "bottom-right",
                  ]}
                  anchorSize={14}
                  anchorCornerRadius={7}
                  anchorStroke="#c8a96a"
                  anchorFill="#0e0f12"
                  borderStroke="#c8a96a"
                  borderDash={[4, 4]}
                  rotateAnchorOffset={28}
                  boundBoxFunc={(oldBox, newBox) =>
                    newBox.width < 20 || newBox.height < 20 ? oldBox : newBox
                  }
                />
              </>
            )}
          </Layer>
        </Stage>
      )}

      {handleSrc === null && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-ink/70 px-3 py-1 text-xs text-zinc-400 backdrop-blur">
          Pick a handle on the right to place it on the door
        </div>
      )}
    </div>
  );
}
