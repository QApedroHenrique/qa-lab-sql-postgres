-- `customer` guarda a mesma informação em duas colunas: `active` (inteiro, 1/0) e `activebool` (booleano).
-- Divergência = o cliente está ativo para uma parte do sistema e inativo para outra.
SELECT customer_id, first_name, last_name, active, activebool
  FROM customer
 WHERE (active = 1) IS DISTINCT FROM activebool
 ORDER BY customer_id;
