<div align="center">

# 🗄️ QA Lab — Banco de dados e SQL com PostgreSQL

**Testes do que fica atrás da tela: schema, regras de negócio no banco, qualidade dos dados e massa de teste.
13 defeitos encontrados num banco de exemplo usado há anos pela comunidade PostgreSQL.**

[![SQL](https://github.com/QApedroHenrique/qa-lab-sql-postgres/actions/workflows/sql.yml/badge.svg)](https://github.com/QApedroHenrique/qa-lab-sql-postgres/actions/workflows/sql.yml)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18.7-4169E1?logo=postgresql&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-5-6E9F18?logo=vitest&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)

[**👋 Apresentação**](#-apresentação-sem-termos-técnicos) ·
[**📊 Último relatório**](https://QApedroHenrique.github.io/qa-lab-sql-postgres/) ·
[**🐞 Defeitos**](docs/relatorio-de-defeitos.md) ·
[**📋 Plano**](docs/plano-de-teste.md) ·
[**▶️ Como rodar**](#️-como-rodar)

</div>

---

## 👋 Apresentação (sem termos técnicos)

> Um sistema pode passar em todos os testes de tela e ainda assim guardar **dinheiro errado no banco de dados**: um
> pagamento negativo, um filme alugado para duas pessoas ao mesmo tempo, um relatório que soma a mesma venda três vezes.

Este projeto testa o **banco de dados** de uma locadora de filmes, o **Pagila**: um banco de exemplo publicado pela
comunidade PostgreSQL e usado há anos em cursos e tutoriais. Ele não foi feito por mim, como num trabalho real.

O que foi verificado:
- 🧱 **O banco impede dado impossível?** Por exemplo, devolver o filme antes de alugá-lo.
- 🧮 **As contas do banco estão certas?** Saldo do cliente, programa de fidelidade, relatórios de vendas.
- 🔍 **Os dados já gravados fazem sentido?** Mais de 50 mil aluguéis conferidos regra por regra.

**O que foi encontrado:** 13 defeitos. Os mais graves:
- 💥 A função que calcula **quanto o cliente deve não funciona para ninguém**: foi copiada de outro banco (MySQL) sem adaptação.
- 📅 Desde agosto de 2026, **a locadora não consegue registrar nenhum pagamento**: o banco foi preparado só até julho.
- 📼 **2.908 vezes, a mesma cópia de um filme estava alugada para dois clientes ao mesmo tempo.**
- 💸 O banco aceita **pagamento negativo** e pagamento de um aluguel que não existe.

Cada teste cria os próprios dados e os apaga no fim: o banco termina exatamente como começou.

---

## 👀 Em 30 segundos

| | |
|---|---|
| **Sistema sob teste** | Pagila (commit fixo, conferido por SHA-256) · PostgreSQL 18.7 · ~51 mil aluguéis e pagamentos |
| **Testes** | **25 casos → 29 execuções** em ~2 s: 11 controles e 18 defeitos monitorados |
| **Defeitos** | **13**: 4 críticos, 7 médios, 2 baixos, cada um com a consulta SQL que reproduz |
| **Isolamento** | Cada teste roda numa **transação desfeita no fim**: a massa nunca fica na base |
| **Qualidade dos dados** | 6 regras em **arquivos `.sql` versionados**, que servem também para investigar no DBeaver |
| **CI** | Postgres 18.7 em contêiner, carga do banco, testes e relatório publicado no GitHub Pages |

---

## 🐞 Defeitos encontrados

| Severidade | Quantos | Exemplos |
|---|---|---|
| 🔴 Crítica | 4 | Saldo do cliente nunca calcula · nenhum pagamento novo pode ser gravado · mesma cópia com dois clientes · pagamento negativo e sem aluguel aceitos |
| 🟡 Média | 7 | Saldo estoura acima de 999,99 · multa de filme não devolvido ignorada · fidelidade olha o mês errado · 14.665 pagamentos anteriores ao aluguel |
| 🟢 Baixa | 2 | Fidelidade exclui quem atinge exatamente o mínimo · cliente ativo e inativo ao mesmo tempo |

Mais **4 observações** sem regra suficiente para chamar de defeito. A principal: um relatório de vendas por categoria que,
somado, dá 2,37× a receita real. Tudo no [relatório de defeitos](docs/relatorio-de-defeitos.md).

---

## 🔧 Como funciona

```ts
test.fails('[CT-FUN-03] 1 dia(s) de atraso: aluguel + 1 dólar(es) (BUG-01)', async ({ db }) => {
  // massa sob medida, dentro da transação do teste
  const copia = await criarCopiaDeFilme(db, { prazoDias: 3, precoAluguel: '4.99' });
  const cliente = await criarCliente(db);
  await alugar(db, { copia, cliente, em: '2025-01-01 10:00', devolvidoEm: '2025-01-05 10:00' });

  // oráculo: calculado pelo teste a partir da especificação da função, nunca lido dela
  expect(await saldo(db, cliente)).toBe(499 + 100);
}); // ROLLBACK automático: nada fica no banco
```

- **Transação por teste** (`src/contexto.ts`): `BEGIN` antes, `ROLLBACK` depois. Os testes rodam em paralelo sem se
  enxergar. Até a partição que o BUG-13 obriga a criar é desfeita.
- **Erro esperado sem quebrar o teste** (`tentar()`): um `SAVEPOINT` permite tentar gravar o dado inválido, ler o
  código de erro do Postgres (`23503`, `23505`) e seguir.
- **Qualidade dos dados** ([`sql/qualidade/`](sql/qualidade)): cada regra é uma consulta que devolve as linhas que a
  violam. O teste exige 0 linhas; quem investiga roda o mesmo arquivo e vê os casos.

---

## 🧠 Decisões que fazem diferença

- **Sondar antes de afirmar.** Todo defeito foi visto no banco antes de virar teste. A sondagem achou o que a leitura do
  código não mostraria: as partições de pagamento acabaram em julho de 2026 (BUG-13).
- **Conferir o motivo de cada falha esperada.** Um `test.fails` que quebra na montagem da massa "confirmaria" o defeito
  sem testar nada. Os 18 foram rodados como testes normais, e cada um falha **no defeito**.
- **Defeito escondido atrás de outro.** A função de saldo não roda (BUG-01), então os erros das regras dela ficariam
  invisíveis. O experimento com a correção mínima mostrou um segundo erro, e o teste de valor-limite mostrou um
  **terceiro**: a conta estoura acima de 999,99 antes mesmo de chegar ao primeiro.
- **Sem oráculo, não é defeito.** 24 pagamentos de 0,00 podem ser promoção: viraram observação, não bug.
- **Mesmo relógio da função.** O programa de fidelidade usa a data de hoje; a massa usa o relógio do banco, então o
  teste vale em qualquer dia em que rodar.

---

## 📚 Documentação

| Documento | Conteúdo |
|---|---|
| [Plano de teste](docs/plano-de-teste.md) | Objetivo, escopo, estratégia, oráculos, ambiente, riscos e critérios |
| [Casos de teste](docs/casos-de-teste.md) | 25 casos com técnica ISTQB, prioridade e defeito |
| [Relatório de defeitos](docs/relatorio-de-defeitos.md) | 13 defeitos com consulta de reprodução, impacto e correção, e 4 observações |
| [Consultas de qualidade](sql/qualidade) | 6 regras de dados em SQL puro |
| [Último relatório (Pages)](https://QApedroHenrique.github.io/qa-lab-sql-postgres/) | Relatório interativo do Vitest |

---

## ▶️ Como rodar

**No CI**, o Postgres roda em contêiner. **Localmente**, sem Docker nem instalação:

1. Baixe os [binários do PostgreSQL 18.7 para Windows](https://www.enterprisedb.com/download-postgresql-binaries) e
   extraia a pasta `pgsql` em `.ferramentas/` (ignorada pelo git). Com Postgres instalado, basta apontar `PGHOST` e
   `PGPASSWORD` para ele.
2. Rode:

```bash
npm ci
npm run postgres:subir       # Postgres em 127.0.0.1:5432, só para esta máquina
npm run pagila:carregar      # baixa o Pagila (commit fixo), confere o SHA-256 e carrega (~7 s)
npm test                     # 29 testes (~2 s)
npx vitest run -t "CT-QLD"   # um grupo de casos

npm run lint && npm run typecheck && npm run docs:verificar
```

```
src/          # transação por teste, massa de teste, conversão de dinheiro
sql/          # regras de qualidade dos dados (uma consulta por regra)
tests/        # esquema, funções, relatórios, qualidade
scripts/      # Postgres portátil, carga do Pagila, rastreabilidade, resumo do CI
```

---

## 🤖 Desenvolvimento assistido por IA (Claude Code)

Mesmo fluxo dos outros projetos do laboratório: `/task` → `/plano` → `/questionar` → `/feature` → `/revisar`, com os
artefatos em [`.claude/tasks/`](.claude/tasks/sql-pagila/). A etapa `/questionar` levantou, por exemplo:
- que um defeito podia esconder outros (resolvido citando os dois no teste e confirmando um deles na execução);
- que pagamento antes do aluguel podia ser pré-pagamento legítimo (o Pagila não tem reserva: registrado como suposição);
- que "devolver às 10:00 e alugar de novo às 10:00" não pode contar como sobreposição.

---

<div align="center">

**Outros projetos do QA Lab:**
[E2E com Playwright + QA manual](https://github.com/QApedroHenrique/qa-lab-e2e-playwright) ·
[Testes de API com Playwright](https://github.com/QApedroHenrique/qa-lab-api-playwright) ·
[Segurança com OWASP ZAP](https://github.com/QApedroHenrique/qa-lab-seguranca-zap) ·
[Performance com k6](https://github.com/QApedroHenrique/qa-lab-performance-k6) ·
[API de pagamentos (Jest + Postman)](https://github.com/QApedroHenrique/qa-lab-api-pagamentos)

Feito por **Pedro Henrique Barbosa dos Santos** · Licença MIT

</div>
