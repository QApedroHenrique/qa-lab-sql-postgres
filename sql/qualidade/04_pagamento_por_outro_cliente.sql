-- Pagamento feito por um cliente diferente de quem alugou.
SELECT p.payment_id, p.rental_id, p.customer_id AS cliente_que_pagou, r.customer_id AS cliente_que_alugou, p.amount
  FROM payment p
  JOIN rental r USING (rental_id)
 WHERE p.customer_id <> r.customer_id
 ORDER BY p.payment_id;
