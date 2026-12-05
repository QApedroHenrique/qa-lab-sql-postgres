# Plano de teste — Banco de dados do Pagila

| | |
|---|---|
| **Sistema sob teste** | [Pagila](https://github.com/devrimgunduz/pagila) `6ea53f8` (2026-11-01): banco de exemplo da comunidade PostgreSQL (locadora de filmes, port do Sakila do MySQL), com schema, funções, views, triggers e ~51 mil aluguéis |
| **Banco** | PostgreSQL 18.7 (o schema usa `uuidv7()` e coluna gerada `VIRTUAL`, que só existem no 18) |
| **Ferramentas** | Vitest · `pg` (node-postgres) · TypeScript · psql · GitHub Actions (Postgres em contêiner de serviço) |
| **Autor** | Pedro Henrique Barbosa dos Santos |
| **Data** | 2026-12-04 |

## 1. Objetivo
Testar o que fica **atrás da tela**:
- se o schema impede dado impossível;
- se as regras de negócio que vivem no banco (funções e views) fazem o que a própria especificação diz;
- se os dados já gravados são coerentes.

Um sistema pode passar em todos os testes de interface e de API e, ainda assim, ter dinheiro errado no banco.

## 2. Escopo
| Dentro | Fora |
|---|---|
| Constraints, chaves e triggers (`tests/esquema.test.ts`) | Tabela `film_embedding` (extensão pgvector) |
| Funções: `get_customer_balance`, `inventory_in_stock`, `rewards_report` | Desempenho de consultas (`EXPLAIN`) |
| Views de vendas: `sales_by_store`, `sales_by_film_category` | Corrigir o Pagila: o projeto testa e relata |
| Qualidade dos dados carregados (`sql/qualidade/`) | Permissões e segurança do banco |

## 3. Estratégia
1. **Sondar antes de afirmar.** Cada comportamento foi observado no banco (psql) antes de virar teste. A sondagem achou
   defeitos que a leitura do código não mostraria sozinha, como as partições que acabaram em jul/2026 (BUG-13).
2. **Transação por teste.** A fixture `db` abre uma transação e a desfaz no fim. A massa nunca fica na base e os testes
   rodam em paralelo sem se enxergar.
3. **Massa sob medida.** Construtores (`src/massa.ts`) criam só o que o caso precisa, com o valor que importa explícito
   (prazo de 3 dias, reposição de 20,00, 201 aluguéis para estourar 999,99). Nada depende de qual cliente ou filme
   existe na base.
4. **Erro esperado sem derrubar a transação.** `tentar()` usa `SAVEPOINT`: o teste tenta gravar o dado inválido, lê o
   código de erro do Postgres (`23503`, `23505`) e continua.
5. **Defeito vira teste.** Teste do comportamento correto com `test.fails` + BUG-NN. Ele falha enquanto o defeito
   existir e avisa quando for corrigido.
6. **Conferir o motivo da falha.** Uma execução com os `test.fails` como testes normais mostrou que cada um falha **no
   defeito** (asserção ou erro do Postgres esperado), nunca na montagem da massa.

## 4. Oráculos
| Fonte | Usada para | Exemplo |
|---|---|---|
| **A especificação dentro do banco** | Funções | Comentário de `get_customer_balance` (4 regras); nomes `last_month_*` e "minimum" no `rewards_report` |
| **Cálculo pelo teste, a partir da massa** | Saldo | 1 aluguel de 4,99 + 1 dia de atraso = 5,99; nunca o valor lido da própria função |
| **Cálculo independente** | Views | Mesma soma escrita de outro jeito (subconsultas em vez da cadeia de JOINs da view) |
| **Regra física do negócio** | Schema e dados | Uma cópia está num lugar só; devolução não vem antes da retirada; pagamento não é negativo |
| **Coerência interna** | Dados | `active` e `activebool` dizem a mesma coisa |

Sem regra definida não há defeito: o que não tem oráculo vai como **observação** no relatório (ex.: 24 pagamentos de 0,00).

## 5. Ambiente e dados
- **Versões fixas:** Pagila no commit `6ea53f8`, com **SHA-256 conferido** na carga, e Postgres 18.7 local e no CI.
- **Carga** (`npm run pagila:carregar`):
  - recria o banco `pagila` e tira os 7 blocos do pgvector (a contagem é conferida);
  - confere as contagens principais (51.805 aluguéis, 51.061 pagamentos, 999 clientes);
  - recusa qualquer host que não seja local, porque **apaga o banco**.
- **Local:** Postgres portátil em `.ferramentas/`, escutando só em `127.0.0.1`. **CI:** contêiner `postgres:18.7`, e a
  carga usa o `psql` do próprio contêiner.
- **Datas:** o `rewards_report` usa `CURRENT_DATE`. A massa calcula as datas no relógio do banco, então o teste vale em
  qualquer dia.

## 6. Riscos e tratamento
| Risco | Tratamento |
|---|---|
| Massa vazando entre testes | `ROLLBACK` no fim de todo teste; nenhum `COMMIT` no código de teste |
| Teste "falhando como esperado" pelo motivo errado | Pré-condições antes da chamada; execução com os `test.fails` como testes normais para ler cada motivo |
| Defeito mascarado (o BUG-01 impede ver os BUG-02 a 04) | Os testes citam os dois defeitos. O BUG-04 foi confirmado na execução (estoura antes do BUG-01); BUG-02 e 03, por revisão de código, registrados como tal |
| Teste dependente da data de hoje | Datas da massa a partir de `CURRENT_DATE`; partição do mês criada na transação do teste (BUG-13) |
| Base diferente entre execuções | Commit fixo + SHA-256 + contagens; o teste de qualidade afirma a regra (0 violações), não a contagem de hoje |

## 7. Critérios de entrada e saída
- **Entrada:** Postgres 18.7 no ar; carga com SHA-256 e contagens conferidos.
- **Saída (CI verde):** lint, tipos e rastreabilidade passam; todo controle passa; todo defeito conhecido continua se
  reproduzindo. Um `test.fails` que passa deixa o CI vermelho: o defeito pode ter sido corrigido, e o relatório precisa
  ser atualizado.

## 8. Entregáveis
- [Casos de teste](casos-de-teste.md): 25 casos, 29 execuções.
- [Relatório de defeitos](relatorio-de-defeitos.md): 13 defeitos com consulta de reprodução, impacto e correção, e
  4 observações.
- Consultas de qualidade reutilizáveis em [`sql/qualidade/`](../sql/qualidade).
- Relatório do Vitest publicado no GitHub Pages a cada execução.
