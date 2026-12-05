# Casos de teste

O ID aparece no nome do teste (`[CT-ESQ-03] ...`): dá para ir do relatório de execução a este documento e ao código.
A consistência entre os dois é verificada no CI (`npm run docs:verificar`).

**Resumo:** 25 casos → 29 execuções (casos com várias entradas geram um teste por entrada). 11 controles e
18 testes de defeito conhecido (`test.fails`).

**Técnicas (ISTQB CTFL):** **PE** particionamento de equivalência · **AVL** análise de valor-limite · **TE** transição de
estado · **SE** suposição de erro · **CI** cálculo independente (oráculo escrito de outro jeito sobre os mesmos dados)

**Prioridade:** 🔴 dinheiro errado ou dado impossível · 🟡 média · 🟢 baixa

**Isolamento:** cada teste roda numa transação desfeita no fim. A massa (clientes, filmes, cópias, aluguéis, pagamentos
e até partições) é criada pelo próprio teste com os construtores de `src/massa.ts` e não sobra na base.

---

## Constraints do schema — `tests/esquema.test.ts`
O teste tenta gravar o dado e confere se o banco recusou.

| ID | Cenário (comportamento correto) | Técnica | Prioridade | Defeito |
|---|---|---|---|---|
| CT-ESQ-01 | Aluguel de cópia inexistente é recusado (FK, `23503`) | PE | 🟡 | — |
| CT-ESQ-02 | O mesmo aluguel (cliente, cópia, instante) não é gravado duas vezes (`23505`) | SE | 🟢 | — |
| CT-ESQ-03 | Devolução antes do aluguel é recusada | AVL | 🟡 | BUG-05 |
| CT-ESQ-04 | Cópia com aluguel aberto não pode ser alugada por outro cliente | TE | 🔴 | BUG-06 |
| CT-ESQ-05 | Pagamento com valor negativo é recusado | AVL | 🔴 | BUG-07 |
| CT-ESQ-06 | Pagamento de aluguel inexistente é recusado | PE | 🔴 | BUG-07 |
| CT-ESQ-07 | O trigger atualiza `last_update` quando o aluguel muda | SE | 🟢 | — |
| CT-ESQ-08 | Um pagamento com a data de hoje é aceito | SE | 🔴 | BUG-13 |

## Funções — `tests/funcoes.test.ts`
Oráculo do saldo: as 4 regras do comentário de `get_customer_balance`. O valor esperado é calculado pelo teste a partir
da massa (prazo 3 dias, aluguel 4,99, reposição 20,00), nunca lido da função.

| ID | Cenário (comportamento correto) | Técnica | Prioridade | Defeito |
|---|---|---|---|---|
| CT-FUN-01 | `inventory_in_stock`: nunca alugada → sim; alugada → não; devolvida → sim (3 entradas) | TE | 🟡 | — |
| CT-FUN-02 | Aluguel devolvido no prazo e pago: saldo 0 | AVL | 🔴 | BUG-01 |
| CT-FUN-03 | Atraso de 0, 1 e 6 dias (até 2× o prazo): aluguel + 1 dólar por dia (3 entradas) | AVL | 🔴 | BUG-01 |
| CT-FUN-04 | Atraso de 7 dias (> 2× o prazo): saldo inclui o custo de reposição | AVL | 🟡 | BUG-01, BUG-02 |
| CT-FUN-05 | Filme ainda não devolvido e atrasado: o atraso é cobrado | SE | 🟡 | BUG-01, BUG-03 |
| CT-FUN-06 | 201 aluguéis (1.002,99): o saldo é calculado sem erro | AVL | 🟡 | BUG-01, BUG-04 |

## Relatórios — `tests/relatorios.test.ts`
| ID | Cenário (comportamento correto) | Técnica | Prioridade | Defeito |
|---|---|---|---|---|
| CT-REL-01 | `sales_by_store` = soma independente dos pagamentos de cada loja | CI | 🟡 | — |
| CT-REL-02 | `sales_by_film_category`: cada categoria = soma independente (ver observação O-1) | CI | 🟢 | — |
| CT-REL-03 | `rewards_report` premia quem passa dos dois mínimos no mês que ele consulta | PE | 🟡 | — |
| CT-REL-04 | `rewards_report` considera as compras do mês passado | SE | 🟡 | BUG-08 |
| CT-REL-05 | `rewards_report` premia quem atinge exatamente o mínimo de compras | AVL | 🟢 | BUG-09 |

A massa do `rewards_report` usa datas tiradas do relógio do banco (`CURRENT_DATE`), o mesmo da função: o teste vale em
qualquer dia em que rodar.

## Qualidade dos dados — `tests/qualidade.test.ts` + `sql/qualidade/`
Cada regra é uma consulta versionada que devolve as linhas que a violam. O teste exige 0 linhas; a mensagem de falha
traz a quantidade e 3 exemplos.

| ID | Regra | Consulta | Prioridade | Defeito |
|---|---|---|---|---|
| CT-QLD-01 | Todo pagamento aponta para aluguel e cliente existentes | `01_pagamento_sem_aluguel_ou_cliente.sql` | 🔴 | — |
| CT-QLD-02 | Nenhuma cópia tem aluguéis sobrepostos no tempo | `02_alugueis_sobrepostos_na_mesma_copia.sql` | 🔴 | BUG-06 |
| CT-QLD-03 | Nenhum pagamento é anterior ao aluguel que paga | `03_pagamento_antes_do_aluguel.sql` | 🟡 | BUG-10 |
| CT-QLD-04 | O pagamento é feito pelo cliente que alugou | `04_pagamento_por_outro_cliente.sql` | 🟡 | BUG-11 |
| CT-QLD-05 | `active` e `activebool` concordam | `05_active_diverge_de_activebool.sql` | 🟢 | BUG-12 |
| CT-QLD-06 | Todo cliente tem e-mail em formato válido | `06_email_invalido.sql` | 🟢 | — |
