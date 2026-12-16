"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { criarConta, entrar } from "@/app/login/actions";

type Modo = "entrar" | "criar";

// Nota de 0 a 4 para a senha: tamanho e variedade de caracteres.
export function forcaDaSenha(senha: string): number {
  if (!senha) return 0;
  let nota = 0;
  if (senha.length >= 6) nota++;
  if (senha.length >= 10) nota++;
  if (/[a-z]/.test(senha) && /[A-Z]/.test(senha)) nota++;
  if (/\d/.test(senha) && /[^A-Za-z0-9]/.test(senha)) nota++;
  else if (/\d/.test(senha) || /[^A-Za-z0-9]/.test(senha)) nota += senha.length >= 8 ? 1 : 0;
  return Math.min(4, nota);
}
const ROTULO_FORCA = ["", "Fraca", "Razoável", "Boa", "Forte"];

function BotaoEnviar({ modo }: { modo: Modo }) {
  const { pending } = useFormStatus();
  return (
    <button className="primario botao-login" disabled={pending} aria-busy={pending}>
      {pending && <span className="girando" aria-hidden="true" />}
      {pending ? (modo === "entrar" ? "Entrando…" : "Criando conta…") : modo === "entrar" ? "Entrar" : "Criar conta"}
    </button>
  );
}

export default function FormLogin({
  erro,
  info,
  modoInicial,
}: {
  erro?: string;
  info?: string;
  modoInicial: Modo;
}) {
  const [modo, setModo] = useState<Modo>(modoInicial);
  const [senha, setSenha] = useState("");
  const [visivel, setVisivel] = useState(false);
  const [maiuscula, setMaiuscula] = useState(false);
  const forca = forcaDaSenha(senha);
  const criando = modo === "criar";

  return (
    <div className="entrada-cartao">
      <div className="abas-login" role="tablist" aria-label="Entrar ou criar conta">
        {(["entrar", "criar"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={modo === m}
            className={modo === m ? "ativa" : undefined}
            onClick={() => setModo(m)}
          >
            {m === "entrar" ? "Entrar" : "Criar conta"}
          </button>
        ))}
        <span className="aba-marca" data-pos={modo} aria-hidden="true" />
      </div>

      <div key={modo} className="login-cabeca">
        <h2>{criando ? "Crie o seu caderno" : "Bem-vindo de volta"}</h2>
        <p className="muted">
          {criando
            ? "Use um e-mail e uma senha com pelo menos 8 caracteres."
            : "Entre para ver as revisões de hoje."}
        </p>
      </div>

      {erro && (
        <p className="aviso erro" role="alert" key={erro}>
          {erro}
        </p>
      )}
      {info && <p className="aviso info">{info}</p>}

      <form className="stack" action={criando ? criarConta : entrar}>
        <label>
          E-mail
          <input name="email" type="email" autoComplete="email" inputMode="email" required placeholder="voce@exemplo.com" />
        </label>
        <label>
          Senha
          <div className="campo-senha">
            <input
              name="senha"
              type={visivel ? "text" : "password"}
              autoComplete={criando ? "new-password" : "current-password"}
              required
              minLength={criando ? 8 : undefined}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              onKeyUp={(e) => setMaiuscula(e.getModifierState("CapsLock"))}
              onBlur={() => setMaiuscula(false)}
            />
            <button type="button" onClick={() => setVisivel((v) => !v)} aria-pressed={visivel}>
              {visivel ? "Esconder" : "Mostrar"}
            </button>
          </div>
        </label>

        {maiuscula && <p className="aviso-caps">Caps Lock está ligado.</p>}

        {criando && (
          <div className="forca" aria-live="polite">
            <div className="forca-barras" data-nivel={forca}>
              <span />
              <span />
              <span />
              <span />
            </div>
            <span className="muted">{senha ? `Senha ${ROTULO_FORCA[forca].toLowerCase()}` : "Digite uma senha"}</span>
          </div>
        )}

        <BotaoEnviar modo={modo} />
      </form>

      <p className="muted troca-modo">
        {criando ? "Já tem conta?" : "Primeira vez aqui?"}{" "}
        <button type="button" className="link" onClick={() => setModo(criando ? "entrar" : "criar")}>
          {criando ? "Entrar" : "Criar conta"}
        </button>
      </p>
    </div>
  );
}
