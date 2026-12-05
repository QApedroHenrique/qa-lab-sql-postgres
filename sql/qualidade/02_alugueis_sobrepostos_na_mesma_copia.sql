-- Uma cópia física está num lugar só: dois aluguéis da mesma cópia não podem se sobrepor no tempo.
-- Intervalo semiaberto [retirada, devolução): devolver às 10:00 e alugar de novo às 10:00 NÃO é sobreposição.
-- Aluguel sem devolução vai até o infinito (a cópia continua fora).
SELECT a.inventory_id,
       a.rental_id AS aluguel_1, a.rental_date AS retirada_1, a.return_date AS devolucao_1,
       b.rental_id AS aluguel_2, b.rental_date AS retirada_2, b.return_date AS devolucao_2
  FROM rental a
  JOIN rental b ON b.inventory_id = a.inventory_id AND b.rental_id > a.rental_id
 WHERE tstzrange(a.rental_date, coalesce(a.return_date, 'infinity'), '[)')
    && tstzrange(b.rental_date, coalesce(b.return_date, 'infinity'), '[)')
 ORDER BY a.inventory_id, a.rental_id;
