"use client";

import { useActionState, useState } from "react";
import { alterarSenha, type EstadoSenha } from "@/app/login/actions";
import { forcaDaSenha } from "@/components/FormLogin";

const ROTULO_FORCA = ["", "Fraca", "Razoável", "Boa", "Forte"];
const INICIAL: EstadoSenha = { ok: false, mensagem: "" };

export default function AlterarSenha() {
  const [estado, enviar, enviando] = useActionState(alterarSenha, INICIAL);
  const [nova, setNova] = useState("");
  const [visivel, setVisivel] = useState(false);
  const forca = forcaDaSenha(nova);
  const tipo = visivel ? "text" : "password";

  return (
    <section className="card" aria-labelledby="titulo-senha">
      <h2 id="titulo-senha">Alterar senha</h2>
      <p className="muted">Por segurança, confirme a senha atual. A nova precisa ter ao menos 8 caracteres.</p>
      {/* A chave faz o formulário limpar depois de uma troca bem-sucedida. */}
      <form action={enviar} key={estado.ok ? "feito" : "form"} className="stack" style={{ maxWidth: 420 }}>
        <label>
          Senha atual
          <input name="atual" type={tipo} autoComplete="current-password" required />
        </label>
        <label>
          Nova senha
          <input
            name="nova"
            type={tipo}
            autoComplete="new-password"
            minLength={8}
            required
            value={nova}
            onChange={(e) => setNova(e.target.value)}
          />
        </label>
        <div className="forca" aria-live="polite">
          <div className="forca-barras" data-nivel={forca}>
            <span />
            <span />
            <span />
            <span />
          </div>
          <span className="muted">{nova ? `Senha ${ROTULO_FORCA[forca].toLowerCase()}` : "Digite a nova senha"}</span>
        </div>
        <label>
          Repita a nova senha
          <input name="confirmar" type={tipo} autoComplete="new-password" minLength={8} required />
        </label>
        <div className="row">
          <button type="button" onClick={() => setVisivel((v) => !v)} aria-pressed={visivel}>
            {visivel ? "Esconder senhas" : "Mostrar senhas"}
          </button>
          <button className="primario" disabled={enviando}>
            {enviando ? "Salvando…" : "Alterar senha"}
          </button>
        </div>
        {estado.mensagem && (
          <p className={`aviso ${estado.ok ? "ok" : "erro"}`} role="status">
            {estado.mensagem}
          </p>
        )}
      </form>
    </section>
  );
}
