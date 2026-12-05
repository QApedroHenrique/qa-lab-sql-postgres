-- Pagamento que aponta para um aluguel ou cliente que não existe.
-- Importante porque `payment` não tem NENHUMA chave estrangeira (BUG-07): só esta verificação garante a ligação.
SELECT p.payment_id, p.rental_id, p.customer_id, p.amount, p.payment_date
  FROM payment p
 WHERE NOT EXISTS (SELECT 1 FROM rental r WHERE r.rental_id = p.rental_id)
    OR NOT EXISTS (SELECT 1 FROM customer c WHERE c.customer_id = p.customer_id)
 ORDER BY p.payment_id;
