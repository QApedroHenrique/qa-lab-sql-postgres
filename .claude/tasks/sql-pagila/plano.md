# Plano — Testes de banco de dados e SQL no Pagila

## Arquivos
| Arquivo | Mudança |
|---|---|
| `package.json`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`, `.gitignore` | Projeto novo (Vitest, `pg`, TS strict, ESLint) |
| `scripts/postgres-local.mjs` | Sobe/para o Postgres portátil de `.ferramentas/`, preso ao `127.0.0.1` |
| `scripts/carregar-pagila.mjs` | Baixa o Pagila no commit fixo, **confere o SHA-256**, tira o `pgvector` e carrega com `psql` (local e CI) |
| `src/banco.ts` | Pool de conexões; `tentar(sql)` com `SAVEPOINT` (erro esperado não derruba a transação do teste) |
| `src/contexto.ts` | `test` estendido com a fixture `db`: `BEGIN` antes, `ROLLBACK` depois |
| `src/massa/*.ts` | Construtores: `criarFilme`, `criarCopia`, `criarCliente`, `alugar`, `pagar` (com padrões e valores escolhidos pelo teste) |
| `src/dinheiro.ts` | Valor em centavos inteiros (`numeric` do Postgres chega como texto) |
| `sql/qualidade/*.sql` | Uma consulta por regra, devolvendo as linhas que violam |
| `tests/*.test.ts` | `esquema`, `funcoes`, `relatorios`, `qualidade` |
| `scripts/verificar-rastreabilidade.mjs` | CT nos testes × casos; BUG nos testes × relatório |
| `.github/workflows/sql.yml` | Qualidade → testes com Postgres 18.7 em serviço → Pages |
| `docs/` | Plano de teste, casos de teste, relatório de defeitos (com consulta de reprodução) |
| `README.md`, `CLAUDE.md`, `LICENSE`, `.claude/skills/*` | Apresentação, regras e skills adaptadas para banco |

## Passos
1. Esqueleto + scripts do Postgres e da carga (validar: carga limpa e contagens).
2. `banco.ts`, `contexto.ts`, massa, dinheiro.
3. Specs com controles primeiro; depois os defeitos.
4. Rodar `--repeats 3`, conferir no relatório JSON que cada `test.fails` falha **na asserção ou no erro do defeito**.
5. Workflow, docs, README, revisão.

## Casos de teste
| ID | Cenário | Técnica | Prioridade | Defeito |
|---|---|---|---|---|
| CT-ESQ-01 | Controle: aluguel de cópia inexistente é recusado (FK) | PE | 🟡 | — |
| CT-ESQ-02 | Controle: mesmo cliente, cópia e instante duas vezes é recusado (índice único) | SE | 🟢 | — |
| CT-ESQ-03 | Devolução antes do aluguel é recusada | AVL | 🔴 | BUG-05 |
| CT-ESQ-04 | Cópia com aluguel aberto não pode ser alugada de novo | TE | 🔴 | BUG-06 |
| CT-ESQ-05 | Pagamento negativo é recusado | AVL | 🔴 | BUG-07 |
| CT-ESQ-06 | Pagamento de aluguel inexistente é recusado | PE | 🔴 | BUG-07 |
| CT-ESQ-07 | Controle: trigger atualiza `last_update` no `UPDATE` | SE | 🟢 | — |
| CT-FUN-01 | Controle: `inventory_in_stock` (nunca alugada, alugada, devolvida) | TE | 🟡 | — |
| CT-FUN-02 | Saldo: aluguel devolvido no prazo e pago = 0 | AVL | 🔴 | BUG-01 |
| CT-FUN-03 | Saldo: atraso de N dias = aluguel + N | AVL | 🔴 | BUG-01 |
| CT-FUN-04 | Saldo: atraso maior que 2× o prazo inclui o custo de reposição | AVL | 🟡 | BUG-01, BUG-02 |
| CT-FUN-05 | Saldo: filme não devolvido e atrasado cobra o atraso | SE | 🟡 | BUG-01, BUG-03 |
| CT-FUN-06 | Saldo acima de 999,99 é calculado sem erro | AVL | 🟡 | BUG-01, BUG-04 |
| CT-REL-01 | Controle: `sales_by_store` = cálculo independente | — | 🟡 | — |
| CT-REL-02 | Controle: cada categoria de `sales_by_film_category` = cálculo independente | — | 🟢 | — |
| CT-REL-03 | Controle: `rewards_report` traz quem passa do mínimo no mês que ela consulta | PE | 🟡 | — |
| CT-REL-04 | `rewards_report` consulta o mês passado | SE | 🟡 | BUG-08 |
| CT-REL-05 | `rewards_report` inclui quem atinge exatamente o mínimo | AVL | 🟡 | BUG-09 |
| CT-QLD-01 | Controle: nenhum pagamento sem aluguel ou sem cliente | SE | 🔴 | — |
| CT-QLD-02 | Nenhuma cópia com aluguéis sobrepostos | SE | 🔴 | BUG-06 |
| CT-QLD-03 | Nenhum pagamento anterior ao aluguel | SE | 🟡 | BUG-10 |
| CT-QLD-04 | Pagamento feito pelo cliente que alugou | SE | 🟡 | BUG-11 |
| CT-QLD-05 | `active` e `activebool` concordam | SE | 🟢 | BUG-12 |
| CT-QLD-06 | Controle: e-mail de cliente válido | PE | 🟢 | — |

## Riscos de automação
| Risco | Afeta? | Tratamento |
|---|---|---|
| Massa vazando entre testes | **Afeta** | Transação por teste com `ROLLBACK`; nenhum `COMMIT` no código de teste |
| Erro esperado abortando a transação | Afeta | `tentar()` com `SAVEPOINT` / `ROLLBACK TO` |
| Teste dependente da data de hoje | Afeta (`rewards_report` usa `CURRENT_DATE`) | Massa com datas calculadas no próprio banco a partir de `CURRENT_DATE` |
| Oráculo | **Afeta** | Saldo esperado calculado pelo teste a partir da massa; views comparadas com SQL independente; nunca o valor da própria função |
| `test.fails` pelo motivo errado | **Afeta** | Pré-condições verificadas antes da chamada; relatório JSON conferido |
| Paralelismo | Afeta pouco | Transações isoladas; `rewards_report` cria tabela TEMP, que é por sessão |
| Base diferente entre local e CI | Afeta | Mesma versão do Postgres (18.7), mesmo commit do Pagila, SHA-256 conferido na carga |
| Precisão de dinheiro | Afeta | `numeric` lido como texto → centavos inteiros |

## Como validar
```bash
npm run postgres:subir && npm run pagila:carregar
npm test && npx vitest run --repeats 3
npm run lint && npm run typecheck && npm run docs:verificar
```
