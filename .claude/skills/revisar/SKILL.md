---
name: revisar
description: Revisa a implementação de uma tarefa de testes de banco de dados contra o task.md, o plano e as regras do projeto. Último passo do fluxo.
argument-hint: <slug da task>
disable-model-invocation: true
---

# /revisar — revisão final

Revise o que foi implementado para `.claude/tasks/$ARGUMENTS/` (sem argumento: pasta mais recente).
Base: `git diff`, `task.md` e `plano.md`.

Papel: revisor exigente. Só aponte problemas reais, com arquivo:linha e um cenário concreto.
Não corrija nada sem o usuário pedir.

## Checklist
1. **Critérios de aceite:** cada um tem teste que **falharia** se o comportamento quebrasse?
2. **Oráculo:** esperado calculado pelo teste ou por consulta independente, nunca lido da função ou view testada.
3. **Isolamento:** toda massa dentro da transação; nenhum `COMMIT`; o teste não depende de dado criado por outro.
4. **Defeitos:** cada `test.fails` tem BUG-NN no relatório, com consulta de reprodução, e falha pelo motivo certo.
5. **Massa:** valores que importam para o caso estão explícitos; nada depende de qual cliente ou filme existe na base.
6. **Estabilidade:** passou com `--repeats 3`; nada depende do dia em que roda (datas a partir de `CURRENT_DATE`).
7. **Rastreabilidade:** IDs sem repetir, `docs/casos-de-teste.md` atualizado, `npm run docs:verificar` passa.
8. **Escopo:** nada além do pedido; nenhum `test.only`, `console.log` ou código morto.

## Saída
Grave `.claude/tasks/<slug>/revisao.md` e mostre:
```markdown
**Veredito:** aprovado | aprovado com ressalvas | reprovado

| Severidade | Arquivo:linha | Problema | Cenário | Correção sugerida |
```
Se rodou os testes, informe o resultado real. Se não rodou, diga que não rodou.
