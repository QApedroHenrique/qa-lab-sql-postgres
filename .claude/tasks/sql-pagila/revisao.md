# Revisão — sql-pagila

**Veredito:** aprovado com ressalvas

## Checklist
1. **Critérios de aceite:** todos cobertos:
   - massa por construtores;
   - constraints com controle (FK e índice único) e defeitos;
   - saldo com valor-limite;
   - `rewards_report` relativo a hoje;
   - 6 regras de qualidade em SQL versionado;
   - views contra cálculo independente;
   - CI com Postgres 18.7.
2. **Oráculo:**
   - saldo calculado pelo teste a partir da massa e das 4 regras do comentário da função;
   - views comparadas com subconsultas por grupo (escritas de outro jeito);
   - nenhum valor esperado lido da função ou view testada.
3. **Isolamento:** conferido depois de `--repeats 3`. A base ficou idêntica à carga: mesmas contagens, 0 clientes e
   filmes "QA", 0 partições de teste. Nenhum `COMMIT` no código.
4. **Defeitos:** os 18 `test.fails` foram rodados como testes normais para ler o motivo:
   - 13 falham na asserção do defeito;
   - 5 falham no `function if(...) does not exist` do BUG-01;
   - o CT-FUN-06 falha com `numeric field overflow` antes mesmo do BUG-01, o que confirmou o BUG-04 na execução.

   Nenhum falha na montagem da massa.
5. **Massa:** os valores que importam estão explícitos no teste (prazo 3, aluguel 4,99, reposição 20,00, 201
   aluguéis, 7 e 8 compras). Da base só vêm os cadastros fixos (idioma, loja, funcionário e endereço 1).
6. **Estabilidade:** `--repeats 3` deu 29 de 29 como esperado. As datas do `rewards_report` vêm de `CURRENT_DATE` do
   banco. O intervalo semiaberto evita falso positivo de sobreposição no mesmo minuto.
7. **Rastreabilidade:** `docs:verificar` dá 25 casos, 13 defeitos e 6 consultas, tudo batendo.
8. **Escopo:** nenhum `test.only` nem `console.log` em `src` e `tests`; `.ferramentas/`, `relatorio/` e `.vitest/` fora do git.

## Ressalvas
| Severidade | Arquivo:linha | Problema | Cenário | Decisão |
|---|---|---|---|---|
| 🟡 | `.github/workflows/sql.yml` (passo "psql 18.7") | O `psql` do contêiner via `docker exec` não pôde rodar localmente (sem Docker) | Contêiner não encontrado pelo filtro `ancestor`, ou a variável de senha não chega → a carga falha | Validar na 1ª execução do CI (a lição do projeto do ZAP). A carga pela entrada padrão foi validada localmente |
| 🟢 | `tests/funcoes.test.ts` (CT-FUN-02 a 05) | Mascarados pelo BUG-01: hoje não distinguem "regra quebrada" de "função não roda" | Corrigido o BUG-01, um teste pode passar ou continuar falhando por outro motivo | Aceito e documentado: o nome cita os dois defeitos e o CI avisa quando algum passar |
| 🟢 | `src/massa.ts` (`garantirParticaoDePagamento`) | Data interpolada no DDL (`CREATE TABLE ... PARTITION OF` não aceita parâmetro) | Nenhum: a data vem do próprio banco (`inicioDoMes`), não de entrada externa | Aceito |

## Execução
- `npx vitest run --repeats 3`: 11 controles passaram e 18 defeitos falharam como esperado (29 de 29).
- `npm run lint`, `npm run typecheck`, `npm run docs:verificar`: ok.
- `npm run pagila:carregar`: ~7 s, SHA-256 e contagens conferidos.
