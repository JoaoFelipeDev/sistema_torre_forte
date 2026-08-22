/*
  Remove alertas de contrato obsoletos criados pela regra antiga (100% empenhado).
  A regra vigente usa percentual executado sobre o contratado.
*/

UPDATE notifications n
SET read_at = COALESCE(n.read_at, now())
FROM contracts c
WHERE n.type = 'contrato_alerta'
  AND n.read_at IS NULL
  AND (n.metadata->>'contract_id')::uuid = c.id
  AND (
    n.message ILIKE '%empenhado%'
    OR n.metadata ? 'pct_committed'
  )
  AND c.total_value > 0
  AND (COALESCE(c.executed_value, 0) / c.total_value) * 100 < 100;

UPDATE notifications n
SET read_at = COALESCE(n.read_at, now())
FROM contracts c
WHERE n.type = 'contrato_alerta'
  AND n.read_at IS NULL
  AND (n.metadata->>'contract_id')::uuid = c.id
  AND c.total_value > 0
  AND (COALESCE(c.executed_value, 0) / c.total_value) * 100 < 85
  AND COALESCE(n.metadata->>'level', 'warning') = 'warning';
