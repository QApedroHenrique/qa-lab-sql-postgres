# Relatório de defeitos — Pagila (PostgreSQL 18.7)

**Sistema sob teste:** Pagila `6ea53f8` (2026-11-01), sem a tabela `film_embedding` (pgvector) · PostgreSQL 18.7 ·
observado em 2026-12-04.

Cada defeito tem um teste do comportamento **correto**, marcado com `test.fails`: ele falha enquanto o defeito existir,
e o CI avisa quando for corrigido. As consultas de reprodução rodam em qualquer cliente SQL (psql, DBeaver, pgAdmin).
As que gravam algo estão entre `BEGIN` e `ROLLBACK`.

**Severidade:** 🔴 dinheiro errado, dado impossível ou operação parada · 🟡 média · 🟢 baixa
**Como foi achado:** **Execução** (o teste reproduz o defeito) · **Revisão de código** (lido na função; a execução é
bloqueada por outro defeito)

| ID | Resumo | Área | Severidade | Como foi achado | Teste |
|---|---|---|---|---|---|
| BUG-01 | `get_customer_balance` falha para qualquer cliente (`IF` do MySQL e `interval` em `INTEGER`) | Função | 🔴 | Execução | CT-FUN-02 a 06 |
| BUG-02 | Saldo não cobra o custo de reposição quando o atraso passa de 2× o prazo | Função | 🟡 | Revisão de código | CT-FUN-04 |
| BUG-03 | Saldo ignora o atraso de filme ainda não devolvido | Função | 🟡 | Revisão de código | CT-FUN-05 |
| BUG-04 | Saldo estoura acima de 999,99 (`numeric field overflow`) | Função | 🟡 | Execução | CT-FUN-06 |
| BUG-05 | O banco aceita devolução antes do aluguel | Schema | 🟡 | Execução | CT-ESQ-03 |
| BUG-06 | A mesma cópia pode estar alugada para dois clientes ao mesmo tempo (2.908 sobreposições nos dados) | Schema + dados | 🔴 | Execução | CT-ESQ-04, CT-QLD-02 |
| BUG-07 | `payment` sem chave estrangeira e sem CHECK: aceita valor negativo e aluguel inexistente | Schema | 🔴 | Execução | CT-ESQ-05, CT-ESQ-06 |
| BUG-08 | `rewards_report` consulta o mês de 3 meses atrás, não o mês passado | Função | 🟡 | Execução | CT-REL-04 |
| BUG-09 | `rewards_report` exclui quem atinge exatamente o mínimo de compras | Função | 🟢 | Execução | CT-REL-05 |
| BUG-10 | 14.665 pagamentos anteriores ao aluguel que pagam (até 211 dias) | Dados | 🟡 | Execução | CT-QLD-03 |
| BUG-11 | 5 pagamentos feitos por clientes diferentes de quem alugou | Dados | 🟡 | Execução | CT-QLD-04 |
| BUG-12 | 43 clientes com `active` e `activebool` divergentes | Dados | 🟢 | Execução | CT-QLD-05 |
| BUG-13 | Nenhum pagamento posterior a jul/2026 pode ser gravado (partições acabaram, sem `DEFAULT`) | Schema | 🔴 | Execução | CT-ESQ-08 |

---

## BUG-01 — `get_customer_balance` falha para qualquer cliente
- **Reproduzir:** `SELECT get_customer_balance(1, now());`
- **Esperado:** o saldo do cliente pelas 4 regras do comentário da função.
- **Obtido:** `ERROR: function if(boolean, interval, integer) does not exist`, para qualquer cliente, até um sem nenhum
  aluguel.
- **Causa:**
  - `IF(condição, a, b)` é função do MySQL (o Pagila é um port do Sakila). O dump desliga `check_function_bodies`, por
    isso a função é criada sem erro e só quebra quando alguém a chama.
  - Experimento: numa cópia temporária com o `IF` trocado por `CASE`, ela quebra de novo:
    `invalid input syntax for type integer: "5 days"`. A multa é um `interval` gravado numa variável `INTEGER`.
- **Impacto:** nenhum saldo de cliente pode ser consultado. A cobrança de quem deve fica impossível pelo banco.
- **Correção sugerida:** `CASE WHEN ... THEN EXTRACT(DAY FROM ...)` (dias inteiros) e testes de unidade da função no CI
  (como este projeto faz).

## BUG-02 — Saldo não cobra o custo de reposição (regra 3)
- **Especificação (comentário da função):** "IF A FILM IS MORE THAN RENTAL_DURATION * 2 OVERDUE, CHARGE THE REPLACEMENT_COST".
- **Obtido (revisão de código):** nenhuma linha da função lê `film.replacement_cost`. A execução está bloqueada pelo
  BUG-01, mas mesmo com ele corrigido a regra não existe.
- **Impacto:** filme praticamente perdido (atraso maior que o dobro do prazo) é cobrado como um atraso comum.
- **Correção sugerida:** somar `replacement_cost` quando o atraso passar de `rental_duration * 2` dias. A especificação
  precisa dizer se ele **substitui** a multa diária ou **soma** a ela; o teste aceita as duas leituras.

## BUG-03 — Saldo ignora o atraso de filme não devolvido
- **Obtido (revisão de código):** a multa é calculada com `return_date - rental_date`. Com o filme ainda fora,
  `return_date` é nulo, a conta dá nulo e a multa vira 0.
- **Impacto:** quem nunca devolve não paga atraso, e quem devolve atrasado paga.
- **Correção sugerida:** usar `coalesce(return_date, p_effective_date)`.

## BUG-04 — Saldo estoura acima de 999,99
- **Reproduzir:** o CT-FUN-06 cria um cliente com 201 aluguéis de 4,99 (1.002,99) e chama a função.
- **Obtido:** `numeric field overflow`. A soma dos aluguéis estoura antes mesmo do BUG-01, porque os acumuladores são
  `DECIMAL(5,2)` (máximo 999,99).
- **Impacto:** o cliente que mais aluga é justamente o que não consegue ver o saldo.
- **Correção sugerida:** `numeric(12,2)` (ou o mesmo tipo de `payment.amount` somado, sem limite de precisão).

## BUG-05 — Devolução antes do aluguel é aceita
```sql
BEGIN;
INSERT INTO rental (rental_date, inventory_id, customer_id, return_date, staff_id)
VALUES ('2025-01-10 10:00', 1, 1, '2025-01-01 10:00', 1);   -- aceito
ROLLBACK;
```
- **Esperado:** recusa. **Correção:** `CHECK (return_date IS NULL OR return_date >= rental_date)`.
- Os dados carregados não têm nenhum caso (0), então a constraint pode ser criada sem limpeza prévia.

## BUG-06 — A mesma cópia alugada para dois clientes ao mesmo tempo
- **Schema:** só existe o índice único `(rental_date, inventory_id, customer_id)`. Outro cliente pode alugar uma cópia
  que ainda está fora.
- **Dados (`sql/qualidade/02_...`):** **2.908 pares de aluguéis sobrepostos** na mesma cópia. Em 3 cópias (1358, 1435 e
  2408) há dois aluguéis **abertos** ao mesmo tempo. Nelas, `inventory_held_by_customer` devolve só um dos dois
  clientes, sem aviso.
- **Impacto:** estoque e cobrança errados: o sistema não sabe com quem está a cópia.
- **Correção sugerida:** constraint de exclusão
  `EXCLUDE USING gist (inventory_id WITH =, tstzrange(rental_date, coalesce(return_date, 'infinity')) WITH &&)`
  (extensão `btree_gist`). Antes, os 2.908 casos precisam de saneamento.

## BUG-07 — `payment` sem chave estrangeira e sem CHECK de valor
```sql
BEGIN;
INSERT INTO payment (customer_id, staff_id, rental_id, amount, payment_date)
VALUES (1, 1, 999999, -5.00, '2025-01-10');   -- aluguel inexistente e valor negativo: aceito
ROLLBACK;
```
- **Causa:** a tabela é particionada e nenhuma FK foi recriada no dump (o Postgres suporta FK em tabela particionada
  desde a versão 12). Hoje nenhum pagamento é órfão (CT-QLD-01), mas só porque ninguém gravou um.
- **Correção sugerida:** FKs para `rental`, `customer` e `staff`, e `CHECK (amount >= 0)`.

## BUG-08 — `rewards_report` consulta 3 meses atrás
- **Código:** as variáveis se chamam `last_month_start` / `last_month_end`, mas recebem `CURRENT_DATE - '3 month'`.
- **Teste:** um cliente com 8 compras no mês passado não aparece. O controle (CT-REL-03) mostra que, com as mesmas
  compras no mês de 3 meses atrás, ele aparece.
- **Correção sugerida:** `'1 month'`, ou receber o mês como parâmetro (a função também ficaria testável sem depender
  de `CURRENT_DATE`).

## BUG-09 — `rewards_report` exclui quem atinge exatamente o mínimo
- **Código:** `HAVING SUM(amount) > min_dollar_amount_purchased AND COUNT(customer_id) > min_monthly_purchases`.
- **Teste (valor-limite):** exatamente 7 compras com mínimo 7 → fica de fora. O nome do parâmetro é "minimum".
- **Correção sugerida:** `>=` nos dois critérios.

## BUG-10 — Pagamentos anteriores ao aluguel
- **Consulta:** `sql/qualidade/03_pagamento_antes_do_aluguel.sql` → **14.665** pagamentos (29% do total), de 6 minutos
  a 211 dias antes da retirada. Exemplo: o pagamento 20348 é de 23/01/2022, e o aluguel que ele paga (15754) é de
  23/08/2022.
- **Suposição registrada:** o Pagila não tem reserva nem pré-pagamento (todo pagamento aponta para um aluguel).
- **Impacto:** receita lançada no mês errado; relatórios por período (como o `rewards_report`) contam o pagamento num
  mês em que o cliente nem tinha alugado.

## BUG-11 — Pagamentos feitos por outro cliente
- **Consulta:** `sql/qualidade/04_pagamento_por_outro_cliente.sql` → 5 pagamentos, todos do **mesmo aluguel** (4591, do
  cliente 182), feitos por 5 clientes diferentes.
- **Impacto:** o saldo de 6 clientes fica errado (5 pagaram o que não deviam, 1 aparece com o aluguel pago 5 vezes).

## BUG-12 — `active` × `activebool` divergentes
- **Consulta:** `sql/qualidade/05_active_diverge_de_activebool.sql` → 43 clientes (32 com `active = 0` e
  `activebool = true`, 11 o contrário).
- **Impacto:** o cliente é ativo para uma parte do sistema e inativo para outra (a view `customer_list` usa `active`).
- **Correção sugerida:** uma coluna só (a outra vira coluna gerada), ou um `CHECK` que as mantenha iguais.

## BUG-13 — Nenhum pagamento novo pode ser gravado
```sql
BEGIN;
INSERT INTO payment (customer_id, staff_id, rental_id, amount, payment_date) VALUES (1, 1, 1, 4.99, now());
-- ERROR: no partition of relation "payment" found for row
ROLLBACK;
```
- **Causa:** `payment` é particionada por mês, as partições vão de jan/2022 a **jul/2026** e não existe partição `DEFAULT`.
- **Impacto:** desde agosto de 2026, a locadora não consegue registrar nenhum pagamento. É uma falha **operacional**, que
  aparece com o passar do tempo, sem nenhuma mudança de código.
- **Correção sugerida:** criação automática de partições (o próprio repositório do Pagila traz um `pg_partman-setup.sql`
  opcional) e uma partição `DEFAULT` de segurança, com alerta quando ela receber linhas.
- **Efeito nos testes:** para testar o `rewards_report` em meses recentes, a massa cria a partição do mês **dentro da
  transação do teste** (`garantirParticaoDePagamento`), desfeita no fim.

---

## Observações (sem oráculo para chamar de defeito)
| # | Observação | Por que não é defeito (ainda) |
|---|---|---|
| O-1 | `sales_by_film_category`: a soma das categorias dá **405.100,72**, contra **170.962,39** de receita (2,37×) | Cada linha está certa (CT-REL-02): um filme tem até 3 categorias e conta em todas. O risco é alguém somar a coluna como "receita total". Sugestão: nota no relatório ou rateio por categoria |
| O-2 | `sales_by_store` mostra 2 lojas, mas existem 500 cadastradas (498 sem estoque nem clientes, só com funcionários) | Um relatório de vendas que lista só quem vendeu segue um critério defensável. Pergunta para o produto: as 498 lojas são reais? |
| O-3 | 24 pagamentos de 0,00 para aluguéis de 0,99 ou mais | Pode ser promoção ou cortesia: precisa de regra de desconto |
| O-4 | 746 aluguéis devolvidos sem nenhum pagamento | É exatamente o que o saldo (BUG-01) deveria mostrar como dívida |
