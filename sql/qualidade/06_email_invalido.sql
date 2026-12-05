-- E-mail ausente ou fora do formato nome@dominio.tld (contato com o cliente e recuperação de conta).
SELECT customer_id, email
  FROM customer
 WHERE email IS NULL OR email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
 ORDER BY customer_id;
