---
name: plano
description: Gera o plano de ação (plano.md) a partir do task.md de uma tarefa de testes de banco de dados. Segundo passo do fluxo.
argument-hint: <slug da task>
disable-model-invocation: true
---

# /plano — plano de ação

Task: `.claude/tasks/$ARGUMENTS/task.md` (sem argumento: pasta mais recente em `.claude/tasks/`).

Objetivo: gerar `.claude/tasks/<slug>/plano.md`. **Não altere código nesta etapa.**

## Passos
1. Leia o `task.md` e **apenas** os arquivos que serão tocados.
2. Planeje na ordem: massa (`src/massa.ts`) → consultas (`sql/qualidade/`) → testes (`tests/`) → docs.
3. Reaproveite os construtores de massa existentes. Construtor novo só se o teste ficar mais legível.
4. Para cada critério de aceite, defina o caso: próximo ID livre do prefixo (ESQ, FUN, REL, QLD), técnica,
   prioridade e defeito (se houver). Todo defeito tem um controle ao lado.

## Formato do plano.md
```markdown
# Plano — <título>

## Arquivos
| Arquivo | Mudança |

## Passos
1. ... (pequenos e verificáveis)

## Casos de teste
| ID | Cenário | Técnica | Prioridade | Defeito |

## Riscos de automação
Para cada item, "afeta" ou "não afeta" + como será tratado:
massa vazando entre testes · erro esperado abortando a transação · dependência da data de hoje · oráculo (de onde vem
o esperado) · test.fails pelo motivo errado · defeito mascarado por outro · paralelismo · base diferente entre local e
CI · precisão de dinheiro.

## Como validar
Comandos exatos (`npx vitest run -t "CT-XXX"`, `npx vitest run --repeats 3`, `npm run lint`, `npm run typecheck`,
`npm run docs:verificar`).
```

Termine sugerindo `/questionar <slug>`.
