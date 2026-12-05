---
name: task
description: Transforma um pedido solto em uma especificação fechada (task.md) de testes de banco de dados no Pagila. Primeiro passo do fluxo task → plano → questionar → feature → revisar.
argument-hint: <descrição do que você quer testar>
disable-model-invocation: true
---

# /task — especificar a tarefa

Pedido do usuário: **$ARGUMENTS**

Objetivo: gerar `.claude/tasks/<slug>/task.md`, curto e sem ambiguidade. **Não escreva código de teste nesta etapa.**

## Passos
1. Escolha um `<slug>` curto em kebab-case (ex.: `saldo-com-multa`).
2. Leia só o necessário: `docs/casos-de-teste.md`, `docs/relatorio-de-defeitos.md`, as consultas de `sql/qualidade/`
   e a definição dos objetos envolvidos (`\d+ tabela`, `\sf funcao`, `pg_get_viewdef`).
3. **Sonde o banco local** (`npm run postgres:subir`, `npm run pagila:carregar`) com psql antes de afirmar qualquer
   comportamento. O que grava dado vai entre `BEGIN` e `ROLLBACK`. Se não conferiu, registre como suposição.
4. Para cada regra, ache o **oráculo**: especificação no próprio banco (comentário, nome), regra física do negócio,
   coerência entre colunas ou cálculo independente. Sem oráculo, é observação, não defeito.
5. Se faltar informação que **muda o resultado** (regra de negócio, escopo), pergunte ao usuário.

## Formato do task.md
```markdown
# <título>

## Objetivo
1–3 frases: o que será coberto e qual o risco (dinheiro errado, dado impossível, operação parada).

## Comportamento observado
Tabela: área → observado (consulta e resultado) → oráculo.

## Critérios de aceite
- [ ] Dado / quando / então, verificáveis por teste. Controle ao lado de cada defeito.

## Defeitos suspeitos
Viram `test.fails` + BUG-NN se confirmados.

## Fora de escopo
## Suposições
```

Termine dizendo o caminho do arquivo e sugerindo `/plano <slug>`.
