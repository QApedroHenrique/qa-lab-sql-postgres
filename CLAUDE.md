# QA Lab — Banco de dados e SQL (PostgreSQL)

Testes do **banco** do Pagila, a locadora de filmes de exemplo da comunidade PostgreSQL (port do Sakila do MySQL):
schema e constraints, funções e views de regra de negócio, qualidade dos dados gravados e massa de teste sob medida.
O Pagila não é nosso: o projeto testa e relata, não corrige. Tudo em português (código, docs, commits).

## Stack
Node 20+ · Vitest · `pg` (node-postgres) · TypeScript (strict) · PostgreSQL 18.7 · psql · ESLint · GitHub Actions + Pages.

## Comandos
| Comando | Uso |
|---|---|
| `npm run postgres:subir` · `npm run postgres:parar` | Postgres portátil de `.ferramentas/`, só em 127.0.0.1 |
| `npm run pagila:carregar` | Recria o banco `pagila` (commit fixo, SHA-256 e contagens conferidos, sem pgvector) |
| `npm test` | Todos os testes (~2 s) |
| `npx vitest run -t "CT-FUN"` | Um grupo de casos |
| `npm run lint` · `npm run typecheck` | Qualidade do código |
| `npm run docs:verificar` | Rastreabilidade testes × `sql/qualidade/` × `docs/` |

Localmente, o Postgres portátil e o cluster ficam em `.ferramentas/` (ignorada pelo git). No CI, é um contêiner
`postgres:18.7`, e a carga usa o `psql` do próprio contêiner.

## Onde fica cada coisa
- `src/contexto.ts`: `test` com a fixture `db` (transação aberta antes do teste, **ROLLBACK** depois).
- `src/banco.ts`: pool, `tentar()` (comando que pode falhar, com SAVEPOINT) e `umaLinha()`.
- `src/massa.ts`: construtores de massa (`criarFilme`, `criarCopia`, `criarCliente`, `alugar`, `pagar`, `inicioDoMes`,
  `garantirParticaoDePagamento`). `src/dinheiro.ts`: `numeric` (texto) → centavos.
- `sql/qualidade/NN_regra.sql`: cada consulta devolve as linhas que **violam** a regra.
- `tests/*.test.ts`: `esquema`, `funcoes`, `relatorios`, `qualidade`.
- `docs/casos-de-teste.md` (CT-XXX-NN), `docs/relatorio-de-defeitos.md` (BUG-NN), `docs/plano-de-teste.md`.

## Regras que não podem ser quebradas
- **Toda massa de teste dentro da transação do teste.** Nada de `COMMIT`, nada de alterar a base carregada.
  Até a partição criada por causa do BUG-13 é desfeita no ROLLBACK.
- **Só Postgres local.** A carga apaga o banco: o script recusa host que não seja `127.0.0.1`/`localhost`.
- **Oráculo independente:**
  - o saldo esperado é calculado pelo teste a partir da massa;
  - a view é comparada com uma soma escrita de outro jeito;
  - o valor nunca é lido da própria função testada.
- Defeito = teste do comportamento CORRETO com `test.fails` + `(BUG-NN)` no nome + linha no relatório com consulta de
  reprodução. Nunca ajustar o teste para o defeito passar.
- O `test.fails` precisa falhar **no defeito**: pré-condições antes da chamada. Ao criar um, conferir o motivo rodando
  com ele como teste normal.
- Sem oráculo não há defeito: vira **observação** no relatório.
- Dinheiro em centavos inteiros. Nada de `if` dentro de teste: a escolha entre controle e defeito é feita na definição.
- Teste de qualidade afirma a regra (0 violações), nunca a contagem atual.

## Convenções de teste
- Todo teste tem ID no nome: `test('[CT-ESQ-03] ...')`. Prefixos: ESQ (schema), FUN (funções), REL (relatórios),
  QLD (qualidade dos dados).
- Teste novo ⇒ linha nova em `docs/casos-de-teste.md` (ID, cenário, técnica, prioridade 🔴🟡🟢, defeito).
- Regra de qualidade nova ⇒ arquivo novo em `sql/qualidade/` + entrada em `tests/qualidade.test.ts`.

## Fluxo de trabalho com skills
Para qualquer mudança não trivial, usar em ordem: `/task` → `/plano` → `/questionar` → `/feature` → `/revisar`.
Os artefatos ficam em `.claude/tasks/<slug>/` (`task.md`, `plano.md`, `questoes.md`, `revisao.md`).
