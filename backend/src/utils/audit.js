// Writes one audit row. Pass the transaction client so the log commits or rolls back with the change.
async function audit(client, { userId, action, entity, entityId = null, details = {} }) {
  await client.query(
    `INSERT INTO audit_logs (user_id, action, entity, entity_id, details)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, action, entity, entityId, JSON.stringify(details)]
  );
}
module.exports = { audit };
