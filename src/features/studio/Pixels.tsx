import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/** Canvas que desenha um ImageData. Expõe o elemento para animações via WAAPI. */
export const Pixels = forwardRef<
  HTMLCanvasElement,
  { image: ImageData; label: string; className?: string }
>(function Pixels({ image, label, className }, ref) {
  const inner = useRef<HTMLCanvasElement>(null);
  useImperativeHandle(ref, () => inner.current as HTMLCanvasElement);
  useEffect(() => {
    const canvas = inner.current;
    if (!canvas) return;
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d")?.putImageData(image, 0, 0);
  }, [image]);
  return <canvas ref={inner} className={className} role="img" aria-label={label} />;
});
