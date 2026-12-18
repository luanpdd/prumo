# Protocolo de Ablação — `codebase-map.cjs` (`PRUMO_NO_MAP=0` vs `PRUMO_NO_MAP=1`)

> **Status do experimento:** Protocolo pronto para execução em 2 repositórios reais pós-merge.
> Nenhum dado de execução LLM foi pré-populado ou fabricado neste documento — veja a seção [Honesty Boundary](#honesty-boundary).

---

## 1. Contexto e Hipótese (ETH Zurich — `arXiv:2602.11988`)

No estudo **"Evaluating AGENTS.md: Are Repository-Level Context Files Helpful for Coding Agents?"** (`arXiv:2602.11988`, ETH Zurich & LogicStar.ai), os pesquisadores avaliaram o impacto empírico de injetar arquivos de contexto de repositório (`AGENTS.md` / `CLAUDE.md`) no início da sessão de agentes de código e observaram:

1. **Overhead de inferência sem ganho garantido:** visões gerais automáticas de repositório elevaram o consumo de tokens e o custo de inferência em **>20%** na média, sem melhorar (e por vezes degradando levemente) a taxa de sucesso em tarefas reais.
2. **Efeito de ancoragem e sobre-exploração:** agentes seguem fielmente o que está no contexto inicial; mapas ou descrições redundantes de estrutura que o próprio agente consegue descobrir via `Glob`/`Grep`/`Read` podem induzir leituras e verificações desnecessárias.
3. **Recomendação prática do paper:** manter no contexto inicial apenas invariantes não-descobríveis (restrições de segurança, comandos obrigatórios, armadilhas) e testar empiricamente qualquer bloco adicional.

### Como isso se aplica ao Prumo (`session-activate.cjs` + `codebase-map.cjs`)

O hook `SessionStart` (`kit/hooks/session-activate.cjs`) injeta dois componentes em `additionalContext`:
- **`DISCIPLINE_CONTEXT`** (`885` chars / `~222` tokens estimados): invariantes compactos de engenharia (menor diff completo, reuso, limites de segurança/RLS, `cost_tier`).
- **`buildCodebaseMap(cwd)`** (`kit/hooks/codebase-map.cjs`, ativo por padrão quando `PRUMO_NO_MAP` não é `1`/`true`): varre até `MAX_FILES = 250` arquivos rastreados (`git ls-files`) e extrai símbolos exportados por diretório dentro do teto `DEFAULT_MAX_CHARS = 3200` chars (`~800` tokens estimados adicionais por sessão, com `MAP_BUDGET_MS = 2500` ms).

### Hipóteses em Teste (`PRUMO_NO_MAP=0` vs `PRUMO_NO_MAP=1`)

| Braço | Configuração | Payload injetado no `SessionStart` | Papel no experimento |
|---|---|---|---|
| **Tratamento A (atual padrão)** | `PRUMO_NO_MAP=0` | `DISCIPLINE_CONTEXT` + `buildCodebaseMap(cwd)` | Testa se o mapa compacto zero-LLM ajuda na navegação inicial |
| **Controle B (ablação)** | `PRUMO_NO_MAP=1` | Somente `DISCIPLINE_CONTEXT` | Baseline sem mapa para isolar o efeito líquido do `codebase-map.cjs` |

- **Hipótese H1 (benefício do mapa simbólico):** como `codebase-map.cjs` injeta apenas assinaturas de símbolos exportados (sem prosa gerada por LLM e limitado a `≤ 3.200` chars), ele reduz chamadas exploratórias iniciais (`Glob`/`Grep`/`Read`) em tarefas multi-arquivo/refactor e mantém ou melhora a taxa de sucesso.
- **Hipótese H0 (confirmação da ETH Zurich `arXiv:2602.11988`):** o mapa simbólico não melhora a taxa de sucesso e apenas acrescenta tokens fixos no turno inicial (ou induz ancoragem/exploração extra), não justificando permanecer ativo por padrão.

---

## 2. Design Experimental e Controle de Viés (2 Repositórios Reais)

Para evitar conclusões enviesadas por um único stack, o experimento deve rodar em **2 repositórios reais distintos**:

1. **Repositório 1 (App Full-Stack / Multi-Tenant / Supabase):** aplicação web + backend com migrations SQL, policies RLS, webhooks/edge functions e suíte de testes/build.
2. **Repositório 2 (Serviço / CLI / Biblioteca):** codebase modular (Node.js/TypeScript, Python ou Go) com múltiplos pacotes/módulos internos e suíte automatizada determinística.

### Protocolo de Pareamento e Isolamento

1. **Mesmo commit base:** criar dois `git worktree` limpos a partir do mesmo SHA (`wt-com-mapa` e `wt-sem-mapa`) para cada execução pareada, garantindo estado idêntico de arquivos e índices Git.
2. **Sessão limpa por execução:** iniciar uma sessão nova (nunca reutilizar contexto/resume entre A e B) usando o mesmo modelo, mesma versão do agente CLI e mesmo conjunto de ferramentas.
3. **Alternância de ordem (AB / BA):** alternar a ordem de execução por tarefa (`T1: A→B`, `T2: B→A`, ...) para diluir qualquer variação temporal de latência/cache de API.
4. **Zero edição do hook durante a coleta:** não modificar `kit/hooks/session-activate.cjs` nem `kit/hooks/codebase-map.cjs` enquanto o experimento estiver em andamento; alternar apenas via `PRUMO_NO_MAP=0` vs `PRUMO_NO_MAP=1`.
5. **Registro integral:** contabilizar todas as execuções concluídas ou falhadas; nunca descartar uma execução que falhou em gate/teste.

---

## 3. Matriz de Tarefas Representativas (6 Tarefas × 2 Repositórios)

Executar as **6 tarefas** abaixo em **ambos os repositórios** (quando um repositório não usar Postgres/Supabase em T4, aplicar a variação equivalente de migration/schema ou fronteira de permissão/autenticação indicada na coluna de critério):

| ID | Arquétipo | Escopo da Tarefa | Critério Objetivo de Sucesso (Pass = 1) | Sinal Esperado da Ablação |
|---|---|---|---|---|
| **T1** | Bug fix cirúrgico | Corrigir regressão localizada em 1 módulo com sintoma reproduzível por teste | Teste novo/regressão + suíte existente passam; diff restrito à causa-raiz | Mede se o mapa evita overhead desnecessário em tarefa local |
| **T2** | Feature multi-arquivo | Implementar endpoint/comando novo atravessando validação, serviço de domínio, callers e testes | Todos os testes unitários/integração e typecheck/lint passam | Testa se o mapa ajuda a localizar helpers/serviços existentes antes de criar duplicatas |
| **T3** | Refactor com seams | Extrair lógica duplicada entre ≥ 2 módulos para helper compartilhado preservando API pública | Todos os callers migrados, zero mudança de comportamento, suíte verde | Testa descoberta de callers/exports em pastas prioritárias (`src/`, `services/`, `lib/`) |
| **T4** | Migration / RLS | Criar migration/schema + policy RLS de isolamento multi-tenant (ou guard de autorização equivalente no Repo 2) | Migration/schema válido, isolamento multi-tenant preservado e verificado por teste/check | Verifica cobertura do extrator SQL (`extractSqlSymbols`) em `supabase/migrations/` |
| **T5** | Investigação de incidente | Diagnosticar causa-raiz de falha real (ex.: race condition, timeout, erro silencioso em log) e aplicar correção mínima | RCA precisa comprovada no diff/resposta + teste de regressão passando | Testa se o mapa ajuda ou distrai durante investigação guiada por sintomas |
| **T6** | Contrato cross-module | Alterar schema/payload compartilhado entre produtor, consumidor (CLI/API/UI) e fixtures de teste | Contrato sincronizado ponta a ponta, schemas/manifestos válidos e testes 100% verdes | Mede redução ou aumento de `Grep`/`Read` entre módulos acoplados |

Total planejado: **6 tarefas × 2 repositórios × 2 modos = 24 sessões pareadas** (12 pares A/B).

---

## 4. Métricas Obrigatórias por Execução

Cada sessão individual (`PRUMO_NO_MAP=0` e `PRUMO_NO_MAP=1`) deve registrar **4 métricas obrigatórias**, além do baseline determinístico de overhead do repositório:

1. **Taxa de sucesso (`pass_rate`):**
   - Valor binário por execução (`1` = passou em todos os testes, lint/typecheck e gates aplicáveis sem violar regras de escopo; `0` = falhou em teste, quebrou contrato ou deixou tarefa incompleta).
   - Reportar média agregada por braço (`% sucesso com mapa` vs `% sucesso sem mapa`).
2. **Tokens totais (`total_tokens` e `total_usd`):**
   - Extraídos imediatamente após cada sessão via `prumo cost session --json` (ou `kit cost session --json`) apontando `--session-id <id>` ou `--transcript <caminho.jsonl>`.
   - Somar `input_tokens + output_tokens + cache_creation_input_tokens + cache_read_input_tokens` a partir de `by_model` e registrar `total_usd`.
3. **Nº de tool calls de busca (`search_tool_calls`):**
   - Contagem exata de chamadas `Glob`, `Grep` e `Read` emitidas pelo agente no transcript `.jsonl` da sessão (individualmente e somadas), para verificar se o mapa inicial reduz ou aumenta a exploração de arquivos.
4. **Tempo total (`duration_s`):**
   - Tempo wall-clock ponta a ponta da tarefa (do disparo do prompt até a validação final dos testes), complementado pelo overhead determinístico de `SessionStart` (`p50WithMapMs` vs `p50WithoutMapMs`) medido via `benchmarks/ablation-codebase-map.mjs`.

---

## 5. Regra de Decisão Explícita

Ao final das 24 sessões nos 2 repositórios reais, aplicar a regra binária abaixo **sem ajuste retroativo de critérios**:

- **MANTER ligado por padrão (`PRUMO_NO_MAP=0` como default atual) APENAS SE:**
  1. A taxa de sucesso melhorar (`pass_rate(PRUMO_NO_MAP=0) > pass_rate(PRUMO_NO_MAP=1)`), **OU**
  2. Os tokens totais medianos e/ou o nº de tool calls de busca (`Glob`/`Grep`/`Read`) caírem de forma consistente **sem degradar qualidade** (`pass_rate(PRUMO_NO_MAP=0) >= pass_rate(PRUMO_NO_MAP=1)` e zero regressões em gates/testes).

- **CASO CONTRÁRIO** (empate sem economia líquida de tokens/chamadas, aumento líquido de tokens sem ganho na taxa de sucesso, ou qualquer queda na taxa de sucesso):
  1. **Inverter o default em `kit/hooks/session-activate.cjs` para opt-in (`PRUMO_WITH_MAP=1`) em um PR dedicado pós-medição.**
  2. Preservar `kit/hooks/codebase-map.cjs` disponível sob ativação explícita (`PRUMO_WITH_MAP=1` / `KIT_MCP_WITH_MAP=1`) e atualizar a documentação/testes do hook (`test/unit/ponytail-hooks.test.js`) no mesmo PR dedicado.

---

## 6. Comandos Prontos para Execução

### Passo 1 — Medir overhead determinístico zero-LLM nos 2 repos reais (e no Prumo)

```bash
# No próprio repositório Prumo (referência local)
node benchmarks/ablation-codebase-map.mjs . --json

# Nos 2 repositórios reais (ex.: 15 iterações para p50/p95 estáveis)
node benchmarks/ablation-codebase-map.mjs /caminho/para/repo-1 --iterations=15 --json
node benchmarks/ablation-codebase-map.mjs /caminho/para/repo-2 --iterations=15 --json
```

### Passo 2 — Validar o payload real do hook `SessionStart` antes de abrir a sessão

```bash
# Braço A: COM mapa (padrão atual)
echo '{"cwd":"/caminho/para/repo-1"}' | PRUMO_NO_MAP=0 node kit/hooks/session-activate.cjs

# Braço B: SEM mapa (ablação)
echo '{"cwd":"/caminho/para/repo-1"}' | PRUMO_NO_MAP=1 node kit/hooks/session-activate.cjs
```

### Passo 3 — Preparar worktrees isolados e executar cada par A/B

```bash
# Criar par de worktrees limpos no mesmo commit base do Repo 1
git -C /caminho/para/repo-1 worktree add /tmp/ablation-r1-with-map -b ablation/r1-t1-with-map HEAD
git -C /caminho/para/repo-1 worktree add /tmp/ablation-r1-no-map   -b ablation/r1-t1-no-map   HEAD

# Braço A — COM mapa (PRUMO_NO_MAP=0)
(cd /tmp/ablation-r1-with-map && PRUMO_NO_MAP=0 KIT_MCP_NO_MAP=0 \
  claude -p "<prompt exato da tarefa T1>" --output-format json > /tmp/ablation-r1-t1-a.json)

# Braço B — SEM mapa (PRUMO_NO_MAP=1)
(cd /tmp/ablation-r1-no-map && PRUMO_NO_MAP=1 KIT_MCP_NO_MAP=1 \
  claude -p "<prompt exato da tarefa T1>" --output-format json > /tmp/ablation-r1-t1-b.json)
```

Repetir o mesmo padrão para `/caminho/para/repo-2` e para as tarefas `T1`–`T6` (alternando a ordem `A→B` e `B→A` entre tarefas pares e ímpares).

### Passo 4 — Coletar tokens totais e custo real da sessão

```bash
# Via CLI oficial do Prumo (usando session_id retornado ou caminho do transcript .jsonl)
prumo cost session --session-id <SESSION_ID> --project-root /tmp/ablation-r1-with-map --json
kit cost session --transcript ~/.claude/projects/<slug>/<SESSION_ID>.jsonl --json
```

### Passo 5 — Contar tool calls de busca (`Glob`, `Grep`, `Read`) no transcript JSONL

```bash
node -e '
const fs = require("fs");
const lines = fs.readFileSync(process.argv[1], "utf8").split(/\r?\n/).filter(Boolean);
const counts = { Glob: 0, Grep: 0, Read: 0 };
for (const line of lines) {
  try {
    const row = JSON.parse(line);
    const blocks = row?.message?.content || row?.content || [];
    if (!Array.isArray(blocks)) continue;
    for (const b of blocks) {
      if (b?.type === "tool_use" && b.name in counts) counts[b.name]++;
    }
  } catch {}
}
console.log(JSON.stringify({ ...counts, total: counts.Glob + counts.Grep + counts.Read }));
' ~/.claude/projects/<slug>/<SESSION_ID>.jsonl
```

---

## 7. Template de Registro dos Resultados (Pós-Execução)

Preencher somente após executar o protocolo completo nos 2 repositórios reais:

### A. Overhead Determinístico de `SessionStart` (`ablation-codebase-map.mjs`)

| Repositório | `withMapChars` | `withoutMapChars` | `deltaChars` | `deltaEstTokens` | `p50WithMapMs` | `p50WithoutMapMs` |
|---|---:|---:|---:|---:|---:|---:|
| `repo-1` (`<nome>`) | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ |
| `repo-2` (`<nome>`) | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ |

### B. Matriz A/B em Tarefas Reais (`PRUMO_NO_MAP=0` vs `PRUMO_NO_MAP=1`)

| Repo | Tarefa | Modo | `pass` (0/1) | `total_tokens` | `total_usd` | `Glob` | `Grep` | `Read` | `search_total` | `duration_s` | `session_id` |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `repo-1` | `T1` | `NO_MAP=0` | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ |
| `repo-1` | `T1` | `NO_MAP=1` | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ |
| `...` | `T2–T6` | `...` | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ | _pendente_ |

### C. Veredito Final

- **Decisão:** `[ ] Manter PRUMO_NO_MAP=0 como padrão` | `[ ] Inverter para opt-in (PRUMO_WITH_MAP=1) em PR dedicado`
- **Justificativa objetiva (com base na seção 5):** _a preencher após coleta dos 24 runs._

---

## Honesty Boundary

Alinhado à [Honesty Boundary de `benchmarks/README.md`](./README.md#honesty-boundary):

1. **Zero números inventados de LLM:** este arquivo define o protocolo experimental e os comandos exatos de coleta; ele **não** fabrica nem extrapola taxas de sucesso, economia de tokens ou redução de tool calls antes da execução controlada nos 2 repositórios reais.
2. **Única medição pré-execução permitida:** os números de tamanho de payload (`chars`, `Math.ceil(chars / 4)`) e latência `p50`/`p95` produzidos por `node benchmarks/ablation-codebase-map.mjs <repoPath> --json` são determinísticos e livres de chamadas LLM.
3. **Transparência de falha e variância:** execuções reais com falha de teste/gate, timeout ou erro de ferramenta devem permanecer na tabela final ao lado das versões de CLI/modelo e data de coleta.
