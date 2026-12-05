# Testes de banco de dados e SQL no Pagila (PostgreSQL 18)

## Objetivo
Mostrar o trabalho de QA **dentro do banco**:
- validar o dado que nenhuma tela mostra;
- testar regras de negócio que vivem em funções e views;
- conferir se o schema impede dado impossível;
- montar massa de teste sob medida, sem sujar a base.

O sistema sob teste é o **Pagila**, banco de exemplo oficial da comunidade Postgres (locadora de filmes, port do Sakila do
MySQL). Ele não foi escrito por mim, como num trabalho real: tem schema, funções e dados de terceiros.

## Sistema sob teste
- Pagila em `devrimgunduz/pagila`, **commit fixo** `6ea53f8` (2026-11-01). Licença PostgreSQL.
- PostgreSQL **18.7**. O schema usa `uuidv7()` e coluna gerada `VIRTUAL`, que só existem no 18.
- Carga observada: 51.805 aluguéis, 51.061 pagamentos, 999 clientes, 4.581 cópias, 1.000 filmes.
- Fora: a tabela `film_embedding` (extensão `pgvector`, que não vem no Postgres padrão). Saem 7 blocos do schema e 1
  dos dados, e nada mais depende deles.

## Comportamento observado (sondagem em 2026-12-04, antes de escrever qualquer teste)
| Área | Observado | Oráculo |
|---|---|---|
| `get_customer_balance` | **Falha para qualquer cliente**, até sem aluguel: `function if(boolean, interval, integer) does not exist` (o `IF()` é do MySQL). Com o `IF` trocado por `CASE` numa cópia, falha de novo: grava `interval` numa variável `INTEGER` | O próprio comentário da função (4 regras) |
| `get_customer_balance` (revisão de código) | Regra 3 (custo de reposição se atrasar mais de 2× o prazo) **não aparece no código**; atraso de filme ainda não devolvido é ignorado (`return_date` nulo); acumuladores `DECIMAL(5,2)` estouram acima de 999,99 | Comentário da função |
| `rewards_report` | As variáveis se chamam `last_month_*`, mas o período é `CURRENT_DATE - 3 meses`; `HAVING ... > mínimo` exclui quem atinge exatamente o mínimo | Nome e comentários da função ("minimum monthly purchases") |
| Schema | Aceita devolução antes do aluguel, pagamento negativo, pagamento de aluguel inexistente (`payment` não tem nenhuma FK) e a **mesma cópia alugada duas vezes ao mesmo tempo** | Regra física do negócio: uma cópia está num lugar só |
| Dados | 2.908 pares de aluguéis sobrepostos na mesma cópia; 3 cópias com 2 aluguéis abertos; 14.665 pagamentos anteriores ao aluguel (até 211 dias); 5 pagamentos feitos por cliente diferente de quem alugou; 43 clientes com `active` × `activebool` divergentes | Regras acima + coerência entre colunas |
| Controles que passam | Sem pagamento órfão; e-mails válidos; FKs de `rental` funcionam; `sales_by_store` = cálculo independente | — |
| Observações sem oráculo | `sales_by_film_category`: a soma das categorias é 2,37× a receita (um filme tem até 3 categorias); 24 pagamentos de 0,00; 746 aluguéis devolvidos sem pagamento | Precisam de regra de negócio |

## Escopo de execução
Vitest + `pg` (TypeScript). Cada teste roda **dentro de uma transação desfeita no fim** (`ROLLBACK`): a massa de teste
nunca fica na base, e os testes podem rodar em paralelo. As verificações de qualidade leem a base carregada, sem alterar.
CI: Postgres 18.7 como contêiner de serviço. Localmente: Postgres portátil em `.ferramentas/`, preso ao `127.0.0.1`.

## Critérios de aceite
- [ ] Massa de teste por construtores (`src/massa/`): cada teste cria só o que precisa, com valores escolhidos para o
      caso (prazo, preço, atraso), e nada sobra depois.
- [ ] Constraints: cada dado impossível tem um teste que tenta gravá-lo. Controle: o que o schema já impede.
- [ ] Funções: saldo com valor-limite (no prazo, atraso de N dias, atraso > 2× o prazo, não devolvido, estouro), com
      valor esperado **calculado pelo teste a partir da massa**, nunca lido da função.
- [ ] `rewards_report` com massa relativa à data de hoje (a função usa `CURRENT_DATE`).
- [ ] Qualidade dos dados: consultas versionadas em `sql/qualidade/`, cada uma devolvendo as linhas que violam a regra.
- [ ] Relatórios: views comparadas com um cálculo independente.
- [ ] Defeito = teste do comportamento correto com `test.fails` + BUG-NN no relatório, com a consulta que reproduz.
- [ ] CI com o Postgres 18.7 em contêiner, relatório no GitHub Pages, rastreabilidade conferida.

## Fora de escopo
- `film_embedding` / `pgvector`.
- Desempenho (`EXPLAIN`): fica para depois.
- Corrigir o Pagila. O projeto testa e relata; a correção sugerida vai no relatório.

## Suposições
- Regra 3 do saldo: a especificação não diz se o custo de reposição **substitui** a multa diária ou **soma** a ela.
  O teste só exige que o saldo inclua o aluguel + o custo de reposição (valor mínimo), sem escolher entre as duas.
