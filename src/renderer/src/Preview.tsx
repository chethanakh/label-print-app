import { useEffect, useRef } from "react";
import type { DrawOp } from "../../core/ops";
import { rasterize } from "../../core/raster";
import { rotateBitmap90 } from "../../core/transform";

type Props = { ops: DrawOp[]; width: number; height: number; upright: boolean; actualSize: boolean; round: boolean; thumbnail?: boolean };

/** Shows the exact dots the printer will get. `upright` only turns the finished picture. */
export function Preview({ ops, width, height, upright, actualSize, round, thumbnail }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let image = rasterize(ops, width, height);
    if (upright) for (let i = 0; i < 3; i++) image = rotateBitmap90(image);
    const canvas = ref.current!;
    canvas.width = image.w;
    canvas.height = image.h;
    const data = new ImageData(image.w, image.h);
    image.pixels.forEach((black, i) => {
      data.data.fill(black ? 0 : 255, i * 4, i * 4 + 3);
      data.data[i * 4 + 3] = 255;
    });
    canvas.getContext("2d")!.putImageData(data, 0, 0);
  }, [ops, width, height, upright]);

  return (
    <canvas
      ref={ref}
      aria-label={thumbnail ? undefined : "Label preview"}
      className={`m-auto bg-white ${thumbnail ? "" : "shadow-md"} ${round ? "rounded-full" : ""} ${actualSize ? "" : "max-h-full max-w-full"}`}
    />
  );
}
