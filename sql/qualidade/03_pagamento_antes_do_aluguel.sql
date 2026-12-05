-- Pagamento registrado ANTES da retirada do filme que ele paga.
-- O Pagila não tem reserva nem pré-pagamento: todo pagamento aponta para um aluguel (rental_id).
SELECT p.payment_id, p.rental_id, p.payment_date, r.rental_date, r.rental_date - p.payment_date AS antecedencia
  FROM payment p
  JOIN rental r USING (rental_id)
 WHERE p.payment_date < r.rental_date
 ORDER BY antecedencia DESC;
