---
name: feature
description: Implementa uma tarefa de testes de banco de dados seguindo o plano.md aprovado, com massa, consultas, testes e documentação. Quarto passo do fluxo.
argument-hint: <slug da task>
disable-model-invocation: true
---

# /feature — implementação

Siga `.claude/tasks/$ARGUMENTS/plano.md` (com `task.md` e `questoes.md` como referência).
Sem argumento: pasta mais recente em `.claude/tasks/`. Se não existir plano, pare e sugira `/task` e `/plano`.

## Regras
- Siga o plano. Se precisar desviar, diga o motivo e atualize o `plano.md`. Nada fora do escopo.
- Respeite as "Regras que não podem ser quebradas" do `CLAUDE.md`: massa só dentro da transação, só Postgres local,
  oráculo independente, `test.fails` com `(BUG-NN)` no nome, dinheiro em centavos, sem `if` no teste.

## Ordem
1. Massa → consultas de `sql/qualidade/` → testes com ID no nome (`[CT-XXX-NN]`), controles primeiro.
2. Docs: `docs/casos-de-teste.md`; `docs/relatorio-de-defeitos.md` (consulta de reprodução, esperado, obtido,
   impacto, correção); README se mudou contagem.

## Validação (obrigatória)
1. `npx vitest run --repeats 3`.
2. Confira que cada `test.fails` falha **no defeito**: rode uma cópia com eles como testes normais e leia as mensagens.
3. `npm run lint`, `npm run typecheck`, `npm run docs:verificar`.

Ao final, informe: arquivos alterados, CTs criados, resultado real dos comandos (cole a falha, se houver).
Sugira `/revisar <slug>`. Não faça commit sem o usuário pedir.
