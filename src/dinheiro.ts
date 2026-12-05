/**
 * O `numeric` do Postgres chega no Node como TEXTO ("9.99"), justamente para não perder precisão.
 * Comparar dinheiro em centavos inteiros evita o erro de ponto flutuante (0.1 + 0.2 ≠ 0.3).
 */
export function centavos(valor: string | number): number {
  const texto = String(valor).trim();
  const casamento = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(texto);
  if (!casamento) throw new Error(`valor monetário inválido: "${texto}"`);
  const [, sinal, inteiro, fracao = ''] = casamento;
  const total = Number(inteiro) * 100 + Number(fracao.padEnd(2, '0'));
  return sinal === '-' ? -total : total;
}

/** Centavos → texto para o SQL ("1002.99"). */
export function reais(centavosInteiros: number): string {
  const sinal = centavosInteiros < 0 ? '-' : '';
  const absoluto = Math.abs(centavosInteiros);
  return `${sinal}${Math.floor(absoluto / 100)}.${String(absoluto % 100).padStart(2, '0')}`;
}
