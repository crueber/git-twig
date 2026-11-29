import { useEffect, useRef, useState } from "react";
import { sprout } from "./sprout";

/** The twig mark, sprouting. Without a 2D canvas it is the plain SVG. */
export function TwigMark() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [plain, setPlain] = useState(false);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) {
      setPlain(true);
      return;
    }
    return sprout(element, context);
  }, []);
  if (plain) return <img src="/twig.svg" width="62" height="62" alt="" />;
  return <canvas ref={canvas} width="62" height="62" aria-hidden="true" />;
}
