"use client";

import { useRef } from "react";

// Inclina de leve o conteúdo conforme o ponteiro se move sobre a área (efeito de profundidade).
export default function ArteInterativa({ children }: { children: React.ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null);

  function mover(e: React.PointerEvent<HTMLDivElement>) {
    const el = caixa.current;
    if (!el || e.pointerType === "touch") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--ry", `${(x * 10).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${(-y * 8).toFixed(2)}deg`);
  }
  function sair() {
    caixa.current?.style.setProperty("--ry", "0deg");
    caixa.current?.style.setProperty("--rx", "0deg");
  }

  return (
    <div className="arte-tilt" onPointerMove={mover} onPointerLeave={sair}>
      <div ref={caixa} className="arte-tilt-interno">
        {children}
      </div>
    </div>
  );
}
