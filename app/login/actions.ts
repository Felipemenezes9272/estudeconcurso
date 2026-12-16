"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function entrar(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("senha") ?? ""),
  });

  if (error) redirect(`/login?erro=${encodeURIComponent("E-mail ou senha incorretos.")}`);
  redirect("/");
}

function traduzir(mensagem: string): string {
  if (/already registered|already been registered/i.test(mensagem)) return "Este e-mail já tem conta. Use a aba Entrar.";
  if (/valid email|invalid.*email/i.test(mensagem)) return "Esse e-mail não parece válido.";
  if (/rate limit|too many/i.test(mensagem)) return "Muitas tentativas. Espere alguns minutos e tente de novo.";
  return mensagem;
}

export async function criarConta(formData: FormData) {
  const senha = String(formData.get("senha") ?? "");
  if (senha.length < 8) {
    redirect(`/login?modo=criar&erro=${encodeURIComponent("A senha precisa ter ao menos 8 caracteres.")}`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: String(formData.get("email") ?? "").trim(),
    password: senha,
  });

  if (error) redirect(`/login?modo=criar&erro=${encodeURIComponent(traduzir(error.message))}`);

  // Com confirmação de e-mail ligada no Supabase, ainda não há sessão.
  if (!data.session) {
    redirect(
      `/login?info=${encodeURIComponent("Conta criada. Confirme o e-mail que você recebeu e entre.")}`,
    );
  }
  redirect("/");
}

export type EstadoSenha = { ok: boolean; mensagem: string };

/** Troca a senha de quem está logado: confere a senha atual antes e valida a nova. */
export async function alterarSenha(_anterior: EstadoSenha, formData: FormData): Promise<EstadoSenha> {
  const atual = String(formData.get("atual") ?? "");
  const nova = String(formData.get("nova") ?? "");
  const confirmar = String(formData.get("confirmar") ?? "");

  if (!atual || !nova || !confirmar) return { ok: false, mensagem: "Preencha os três campos." };
  if (nova.length < 8) return { ok: false, mensagem: "A nova senha precisa ter ao menos 8 caracteres." };
  if (nova !== confirmar) return { ok: false, mensagem: "A confirmação não é igual à nova senha." };
  if (nova === atual) return { ok: false, mensagem: "A nova senha precisa ser diferente da atual." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return { ok: false, mensagem: "Faça login de novo para trocar a senha." };

  const conferencia = await supabase.auth.signInWithPassword({ email: user.email, password: atual });
  if (conferencia.error) return { ok: false, mensagem: "A senha atual está incorreta." };

  const { error } = await supabase.auth.updateUser({ password: nova });
  if (error) return { ok: false, mensagem: traduzir(error.message) };
  return { ok: true, mensagem: "Senha alterada. Use a nova senha no próximo login." };
}
