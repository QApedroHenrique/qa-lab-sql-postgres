---
name: questionar
description: Questiona o task.md e o plano.md antes de implementar, apontando o que não foi validado e pode virar teste instável, falso positivo, defeito mascarado ou oráculo fraco. Terceiro passo do fluxo.
argument-hint: <slug da task>
disable-model-invocation: true
---

# /questionar — o que ainda não foi validado

Leia `.claude/tasks/$ARGUMENTS/task.md` e `plano.md` (sem argumento: pasta mais recente).

Papel: QA de dados cético. **Não concorde por padrão.** O objetivo é achar furos antes do teste existir.
Não altere código nem reescreva o plano sozinho.

## O que procurar
Só pontos **concretos para esta tarefa**. Confira no banco local quando der.
- **Falso positivo:** o `test.fails` falharia mesmo sem o defeito (massa quebrada, constraint diferente da suposta)?
- **Falso negativo:** o teste passaria com o defeito? (a massa realmente provoca o caso-limite?)
- **Defeito mascarado:** outro defeito impede a execução de chegar à regra que o teste verifica?
- **Oráculo:** o esperado vem da especificação, de uma regra do negócio ou de um cálculo independente, ou foi copiado
  da própria função ou view?
- **Data e tempo:** a regra depende de `CURRENT_DATE`, fuso horário ou partição por mês?
- **Isolamento:** algo escapa do ROLLBACK (sequência, tabela temporária, `COMMIT` implícito)? Paralelismo com locks?
- **Dados reais × regra:** o caso "estranho" nos dados pode ser legítimo (reserva, promoção, mesmo minuto)?

## Saída
Grave `.claude/tasks/<slug>/questoes.md` e mostre ao usuário:
```markdown
| # | Ponto | Impacto (falso positivo / falso negativo / instabilidade / cobertura / oráculo) | Severidade 🔴🟡🟢 | Sugestão |
```
Depois, **pergunte ao usuário** como resolver os 🔴 que dependem de regra de negócio. Os que têm resolução técnica
clara, resolva e registre. Atualize `task.md`/`plano.md` e sugira `/feature <slug>`.
Se não houver nada relevante, diga em uma linha. Não invente pontos para encher a lista.
