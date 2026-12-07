"use client";

import { usePathname } from "next/navigation";

// Ao trocar de página, o conteúdo entra com uma transição suave (veja .pagina no CSS).
export default function PaginaAnimada({ children }: { children: React.ReactNode }) {
  const caminho = usePathname();
  return (
    <div key={caminho} className="pagina">
      {children}
    </div>
  );
}
