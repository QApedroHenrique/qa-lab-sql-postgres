# Questões — sql-pagila

| # | Ponto | Impacto | Severidade | Sugestão |
|---|---|---|---|---|
| 1 | **Os testes de saldo FUN-02 a 06 falham todos pelo BUG-01**, antes de chegar à regra que cada um verifica. Hoje eles não distinguem "regra 3 quebrada" de "função não roda" | Cobertura (defeito mascarado) | 🟡 | Registrar no teste os dois defeitos (BUG-01 + o próprio). O BUG-02 a 04 vêm da revisão de código e do experimento com a correção mínima, e ficam documentados como tal. Quando o BUG-01 for corrigido, o CI mostra quais passam e quais continuam falhando |
| 2 | **`test.fails` pelo motivo errado:** se o construtor de massa quebrar (ex.: `fulltext` obrigatório em `film`), o teste "falha como esperado" sem chegar na função | Falso positivo | 🟡 | Cada construtor devolve o id criado e o teste confere a pré-condição antes da chamada. Conferir no relatório JSON a mensagem de cada falha esperada |
| 3 | **`rewards_report` com `CURRENT_DATE`**: se a massa usar datas fixas, o teste quebra no mês seguinte | Instabilidade (data) | 🟡 | Datas da massa calculadas no próprio SQL a partir de `CURRENT_DATE`, no mesmo mês que a função usa |
| 4 | **Dados reais do Pagila podem mudar** se alguém subir outro commit | Instabilidade | 🟢 | Commit fixo + SHA-256 dos arquivos na carga; o QLD afirma a regra (0 violações), não a contagem atual, que vai só para o relatório |
| 5 | **Sobreposição "legítima"?** Uma locadora pode ter devolução e novo aluguel no mesmo minuto | Falso positivo | 🟢 | Intervalo semiaberto `[aluguel, devolução)`: devolver às 10:00 e alugar de novo às 10:00 não conta como sobreposição |
| 6 | **Pagamento anterior ao aluguel pode ser pré-pagamento** (reserva) | Oráculo | 🟡 | O Pagila não tem reserva: `payment.rental_id` é sempre de um aluguel. Registrar a suposição no relatório; até 211 dias antes não é reserva plausível |

Nenhum 🔴. Os pontos 2, 3 e 5 já viram regra na implementação.
