import { useEffect, useRef, useState } from "react";
import animation from "../assets/demarrage.html?raw";

export default function Startup({ disabled }: { disabled: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [visible, setVisible] = useState(() => !disabled &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    if (!visible) return;
    const finish = () => setVisible(false);
    const message = (event: MessageEvent) => {
      if (event.source === frame.current?.contentWindow && event.data === "hushback:fin") finish();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish();
    };
    const timeout = window.setTimeout(finish, 3400);
    window.addEventListener("message", message);
    window.addEventListener("keydown", key);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("message", message);
      window.removeEventListener("keydown", key);
    };
  }, [visible]);

  if (!visible || disabled) return null;
  return (
    <div className="hb-intro">
      <iframe ref={frame} sandbox="allow-scripts" srcDoc={animation} title="HUSHBACK" tabIndex={-1} />
      <button type="button" onClick={() => setVisible(false)}>Passer <kbd>Échap</kbd></button>
    </div>
  );
}
