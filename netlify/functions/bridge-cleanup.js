const { response, corsHeaders, supabaseRequest, validatePendingTradeNumbers } = require('./shared/obFvgEngine');

async function patchBridge(t, status, message) {
  const now = new Date().toISOString();
  const body = { status, updated_at: now, error_message: message };
  if (status === 'REJECTED') body.rejected_at = now;
  if (status === 'CANCELLED') body.rejected_at = now;
  const result = await supabaseRequest('obfvg_bridge_trade_ideas', { method: 'PATCH', query: { id: `eq.${t.id}` }, body });
  if (t.source_idea_id) {
    await supabaseRequest('obfvg_ideas', { method: 'PATCH', query: { id: `eq.${t.source_idea_id}` }, body: { status, notes: message, updated_at: now } });
  }
  await supabaseRequest('obfvg_bridge_execution_logs', { method: 'POST', body: { bridge_trade_id: t.id, action: `CLEANUP_${status}`, message, raw: { trade: t } } });
  return result.ok;
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: corsHeaders(), body: '' };
  try {
    const mode = String(event.queryStringParameters?.mode || 'invalid').toLowerCase();
    const q = await supabaseRequest('obfvg_bridge_trade_ideas', {
      query: {
        select: '*',
        status: 'in.(PENDING,SEEN,ACCEPTED,EXECUTING)',
        order: 'created_at.asc',
        limit: '100'
      }
    });
    if (!q.ok) return response(500, { ok: false, error: q.error });
    const rows = q.data || [];
    const changed = [];
    for (const t of rows) {
      const validation = validatePendingTradeNumbers(t);
      if (mode === 'all') {
        await patchBridge(t, 'CANCELLED', 'Manual cleanup: active bridge row cancelled.');
        changed.push({ id: t.id, status: 'CANCELLED', reason: 'Manual cleanup all.' });
      } else if (!validation.ok) {
        await patchBridge(t, 'REJECTED', `Manual cleanup: ${validation.reason}`);
        changed.push({ id: t.id, status: 'REJECTED', reason: validation.reason });
      }
    }
    return response(200, { ok: true, app_name: 'XAUUSD OB/FVG Sweep Auto Engine', mode, checked: rows.length, changed });
  } catch (error) {
    return response(500, { ok: false, error: error.message || String(error) });
  }
};
