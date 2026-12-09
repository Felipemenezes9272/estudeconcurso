import MapaMental from "@/components/MapaMental";
import TextoEstudo from "@/components/TextoEstudo";
import { lerMapaSalvo } from "@/lib/mapa-mental";

// Mostra um conteúdo salvo conforme o tipo: mapa mental interativo ou texto em markdown.
export default function ConteudoView({ tipo, texto }: { tipo: string; texto: string }) {
  if (tipo === "mapa") {
    const raiz = lerMapaSalvo(texto);
    if (raiz) return <MapaMental raiz={raiz} />;
    return <p className="aviso erro">Este mapa mental está danificado. Exclua e gere de novo.</p>;
  }
  return <TextoEstudo texto={texto} />;
}
