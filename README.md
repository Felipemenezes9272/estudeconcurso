# Estudos para Concursos

Sistema pessoal para organizar o edital, registrar estudo e questões e revisar no tempo certo.
Next.js (PWA) + Supabase + Vercel, tudo em planos gratuitos.

## O que já funciona (MVP)

- Login com e-mail e senha
- Cadastro de concursos, matérias (peso e dificuldade) e tópicos (vários de uma vez, um por linha)
- Checklist do edital: clique no status do tópico para avançar (não iniciado → estudando → concluído)
- Ao concluir um tópico, o sistema agenda 4 revisões: 1, 7, 30 e 60 dias depois
- Registro de sessões de estudo, com cronômetro
- Registro de questões (feitas e acertos)
- Painel: revisões de hoje, horas dos últimos 7 dias, taxa de acerto e progresso do edital
- Revisão marcada como "difícil" volta à fila em 3 dias (além das já agendadas)

## Fase 2 (em andamento)

- **Caderno de erros** (`/erros`): registre a questão errada, o motivo (desatenção, lacuna de conteúdo ou
  pegadinha) e uma anotação. A tela mostra os motivos mais frequentes, os tópicos onde você mais erra,
  filtra por motivo e permite marcar como "já dominei".
  Requer rodar `supabase/fase2_erros.sql` uma vez no SQL Editor (depois do `schema.sql`).

- **Relatórios** (`/relatorios`): últimos 7, 30 ou 90 dias, com horas estudadas, dias com estudo, taxa de
  acerto, gráfico de tempo por dia e resumo por matéria (tempo, acerto e progresso do edital).
  Mostra um "ponto de atenção" quando uma matéria tem menos de 70% de acerto em 10 questões ou mais.
  Não precisa de SQL novo: usa os dados que você já registra.

- **Flashcards** (`/flashcards`): crie cartões de pergunta e resposta ligados a um tópico. Cada dia o
  sistema mostra os que vencem; você vê a resposta e avalia (Errei, Difícil, Bom ou Fácil), e o próximo
  intervalo se ajusta sozinho (de 1 dia até no máximo 365). O painel avisa quando há cartões para hoje.
  Requer rodar `supabase/fase2_flashcards.sql` uma vez no SQL Editor.

## Fase 3 (em andamento)

- **Prioridades** (`/prioridades`, link no painel): lista os 10 tópicos que mais merecem atenção agora.
  Pontuação = incidência (o quanto o assunto cai na prova, de 1 a 5, definida por você) × peso da matéria
  × desempenho (a partir de 5 questões no tópico, quem erra mais sobe na lista). Tópicos concluídos só
  voltam se o acerto estiver abaixo de 70%.
  Requer rodar `supabase/fase3_prioridades.sql` uma vez no SQL Editor. Sem isso, a tela avisa o que fazer.

## Importar edital com IA

Em **Edital → Importar edital em PDF com IA** (`/edital/importar`): envie o PDF (até 4 MB; se for grande,
só as páginas do conteúdo programático), o Gemini extrai concurso, banca, cargo, data da prova, matérias
(com peso estimado) e tópicos. Você revisa e edita tudo antes de salvar; nada é gravado antes disso.
Requer a variável `GEMINI_API_KEY` (chave gratuita em aistudio.google.com/apikey) na Vercel, sem o prefixo
`NEXT_PUBLIC_`. Opcional: `GEMINI_MODEL` para trocar o modelo (padrão `gemini-3.8-flash`, com reserva automática em outros modelos atuais).

## Fase 4: Simulados com IA

Em **Simulados** (`/simulados`, link no painel): envie um PDF (apostila, resumo, lei; até 4 MB) e o Gemini
monta de 3 a 20 questões só com o conteúdo dele, em múltipla escolha (A a E) ou certo/errado (estilo
Cebraspe), no nível que você escolher. Você resolve, finaliza e vê o gabarito comentado; dá para refazer.
Se vincular o simulado a um tópico do edital, o resultado entra nos registros de questões (relatórios e
prioridades). Usa a mesma `GEMINI_API_KEY` da importação de edital.
Requer rodar `supabase/fase4_simulados.sql` uma vez no SQL Editor. Sem isso, a tela avisa o que fazer.

## Fase 5: Calendário

Em **Agenda** (`/calendario`): calendário mensal interativo. Toque em um dia para ver o que há nele,
adicionar, editar ou excluir eventos. Mostra datas do edital, a data da prova de cada concurso e as
revisões agendadas. Ao importar um edital em PDF, a IA também lê o cronograma (inscrições, isenção, prova,
gabarito, resultado, recursos) e as datas entram no calendário ao salvar; você revisa antes. O painel
mostra as datas dos próximos 30 dias.
Requer rodar `supabase/fase5_calendario.sql` uma vez no SQL Editor. Sem isso, a tela avisa o que fazer.

## Fase 6: Avisos

O sino no topo (**Avisos**, `/avisos`) mostra um contador de avisos novos e a lista deles: revisões atrasadas
e do dia, cartões do dia, datas do calendário (hoje, amanhã, próximos 7 dias e, para provas, 14 e 30 dias
antes), erros pendentes e dias sem registrar estudo. Os avisos são calculados na hora a partir dos seus
dados; você marca como lido (um a um ou todos) e eles só voltam se a situação mudar.
São avisos dentro do app: não há notificação no celular com o app fechado.
Requer rodar `supabase/fase6_avisos.sql` uma vez no SQL Editor (sem ele, os avisos aparecem, mas não dá para marcar como lido).

Ainda fora do projeto, de propósito: notificações no celular (push) e modo offline.

## Layout e temas

- Menu lateral fixo no computador (com sub-abas da seção atual que abrem deslizando) e gaveta no celular. O botão "Recolher menu" deixa só os ícones.
- Página **Configurações** (`/configuracoes`): tema Automático, Claro, Escuro ou Leitura; cor de destaque (azul, verde, violeta, grafite); tamanho do texto; menu expandido ou só ícones; fundo quadriculado e animações liga/desliga.
- As escolhas ficam em um cookie (`estudos-prefs`) e o servidor já entrega a página no tema certo, sem piscar. A lógica está em `lib/preferencias.ts`.

- **Vaga pretendida:** cada matéria pode ter uma vaga (vazio = comum a todas). Quando o concurso tem 2 ou mais vagas, aparece o botão "Focar nesta vaga", que esconde as matérias das outras vagas. SQL: `supabase/fase11_vaga_materia.sql`.

- **Mapa dos editais:** cada concurso pode ter um local (cidade, UF), que a IA sugere na importação. A tela inicial mostra um mapa com um ponto por edital em 3D com imagem de satélite real (Esri World Imagery), relevo 3D e voo de entrada (MapLibre GL; alternativa vetorial com prédios 3D da OpenFreeMap; tudo gratuito): inclinar e girar, giro automático, globo, tela cheia. Pinos coloridos pela urgência da prova (até 30 dias, até 90, mais, sem data) com contagem de dias e pulso no mais próximo, cartões dos editais com atalho de voo, popup com banca, cargo, data e links para o edital e o plano até a prova, "Tour dos editais" (visita cada um, prova mais próxima primeiro), "Minha localização" com a distância até cada edital e barra de escala; sem WebGL cai no mapa plano (Leaflet + OpenStreetMap). SQL: `supabase/fase12_local_concurso.sql`.

- **Arena de Cartões (jogo):** em Revisões > Arena de cartões. Perguntas contra o relógio com os seus flashcards (4 respostas, 3 vidas, 15 s, combo até x5), recorde, nível e histórico. Não usa IA. SQL: `supabase/fase13_jogo.sql`.

- **Estúdio de estudo e biblioteca:** em Estudo > Por tópico a IA monta resumo, aula completa, mapa mental interativo, Feynman, Cornell, macetes e questões comentadas. Tudo que você salva fica em Estudo > Minha biblioteca (busca e filtro por tipo). SQL: `supabase/fase14_tipo_conteudo.sql`.

- **Banco de questões:** em Questões > Banco de questões. Anexe PDFs de provas ou listas, a IA copia as questões (e o gabarito, quando houver) para você conferir e salvar; depois monte simulados sorteando questões do banco, sem gastar IA. Questões repetidas são ignoradas. Toda questão gerada pela IA (simulados a partir de PDF e quiz do dia) também é guardada no banco; um botão traz as geradas antes disso. SQL: `supabase/fase15_banco_questoes.sql` e `supabase/fase16_origem_questao.sql`.

- **Confiança antes de responder:** nos simulados, marque Chutei / Em dúvida / Tenho certeza em cada questão. O resultado mostra quatro quadrantes (acertou com certeza, acerto frágil, errou sabendo, errou com certeza); erros com certeza vão para o caderno de erros e a calibragem aparece nos relatórios. SQL: `supabase/fase17_confianca.sql`.
- **Plano até a prova:** em Estudo > Plano até a prova. Informe a data, os dias da semana e os minutos por dia; o sistema distribui os tópicos que faltam por prioridade, reserva dias de revisão final e avisa se não cabe. É recalculado a cada visita. SQL: `supabase/fase18_plano_prova.sql`.
- **Segurança:** cabeçalhos de segurança em todas as páginas, senha com no mínimo 8 caracteres ao criar conta, limite de 40 chamadas de IA por hora por pessoa (protege a cota gratuita do Gemini; SQL: `supabase/fase19_limite_ia.sql`) e PDFs limitados a 4 MB e verificados antes de irem à IA. Em Configurações há "Alterar senha" (pede a senha atual).
- **Flashcards com IA por tópico:** em "Estudo por tópico" e em Cartões, escolha um tópico do edital (com enfoque opcional) e a IA gera os cartões sem precisar de conteúdo salvo; ela evita repetir cartões que você já tem e você revisa antes de salvar.

## Como colocar para rodar

### 1. Banco de dados (Supabase)

1. Crie uma conta gratuita em supabase.com e um novo projeto.
2. Abra **SQL Editor**, cole todo o conteúdo de `supabase/schema.sql` e execute. Depois faça o mesmo
   com `supabase/fase2_erros.sql` (caderno de erros) `supabase/fase2_flashcards.sql` (flashcards) e `supabase/fase3_prioridades.sql` (prioridades) `supabase/fase4_simulados.sql` (simulados) `supabase/fase5_calendario.sql` (calendário) e `supabase/fase6_avisos.sql` (avisos).
3. Em **Authentication → Providers → Email**, se quiser entrar logo após criar a conta, desligue
   "Confirm email" (é uso pessoal). Se deixar ligado, confirme o e-mail recebido antes de entrar.
4. Em **Project Settings → API**, copie a **Project URL** e a chave **anon public**.

### 2. Rodar no seu computador

Requer Node.js 20 ou superior.

```bash
cp .env.example .env.local     # preencha as duas variáveis com os dados do passo 1.4
npm install
npm run dev                    # abre em http://localhost:3000
```

Antes de publicar, rode também `npm run typecheck` e `npm run build` e me avise se der erro.

### 3. Publicar (Vercel)

1. Suba o projeto para um repositório no GitHub (o `.gitignore` já exclui `.env.local`).
2. Em vercel.com, importe o repositório e cadastre as mesmas duas variáveis de ambiente.
3. No celular, abra o endereço e use "Adicionar à tela inicial" para instalar como app.

## Segurança

- Cada tabela tem Row Level Security: você só lê e altera as suas linhas. Isso foi testado em um
  Postgres local com dois usuários.
- A chave `anon` é pública por desenho; o que protege os dados são as regras acima.
  **Nunca** coloque a chave `service_role` no projeto.

## Estrutura

```
app/                páginas (painel, edital, estudo, questoes, erros, flashcards, prioridades, relatorios, revisoes, login) e ações
components/         formulário de estudo com cronômetro, lista de revisões, relatórios, menu
lib/                datas, regra das revisões, cálculo dos relatórios, consultas e clientes do Supabase
supabase/            schema.sql (MVP), fase2_erros.sql, fase2_flashcards.sql e fase3_prioridades.sql: tabelas, índices e regras de segurança
_anterior/          arquivos de uma versão anterior, guardados sem uso (podem ser apagados)
```
