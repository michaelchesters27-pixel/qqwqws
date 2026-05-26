const { response, corsHeaders, supabaseRequest, getSettings, round, validatePendingTradeNumbers } = require('./shared/obFvgEngine');

function tokenOk(event) {
  const expected = process.env.BRIDGE_API_KEY || process.env.BRIDGE_API_TOKEN || 'change_this_token';
  const got = event.headers['x-bridge-token'] || event.headers['X-Bridge-Token'] || event.queryStringParameters?.token;
  return String(got || '') === String(expected || '');
}

function normaliseSymbol(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function symbolMatches(tradeSymbol, requested) {
  if (!requested) return true;
  return normaliseSymbol(tradeSymbol) === normaliseSymbol(requested);
}

async function rejectBridgeTrade(t, reason) {
  const now = new Date().toISOString();
  await supabaseRequest('obfvg_bridge_trade_ideas', {
    method: 'PATCH',
    query: { id: `eq.${t.id}` },
    body: { status: 'REJECTED', rejected_at: now, updated_at: now, error_message: reason }
  });
  if (t.source_idea_id) {
    await supabaseRequest('obfvg_ideas', {
      method: 'PATCH',
      query: { id: `eq.${t.source_idea_id}` },
      body: { status: 'REJECTED', notes: reason, updated_at: now }
    });
  }
  await supabaseRequest('obfvg_bridge_execution_logs', {
    method: 'POST',
    body: { bridge_trade_id: t.id, action: 'SERVER_REJECTED_INVALID', message: reason, raw: { trade: t } }
  });
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: corsHeaders(), body: '' };
  if (!tokenOk(event)) return response(401, { ok: false, error: 'Bad bridge token.' });

  try {
    const settings = await getSettings();
    const requestedSymbol = event.queryStringParameters?.symbol || settings.mt5_symbol;
    const autoEnabled = settings.bot_enabled && settings.auto_trading_enabled && !settings.test_mode;

    const q = await supabaseRequest('obfvg_bridge_trade_ideas', {
      query: {
        select: '*',
        status: 'eq.PENDING',
        order: 'created_at.asc',
        limit: '20'
      }
    });
    if (!q.ok) return response(500, { ok: false, error: q.error, auto_enabled: autoEnabled });

    const now = new Date();
    const rows = q.data || [];

    // Expire stale pending rows first.
    const stale = rows.filter((t) => t.expires_at && new Date(t.expires_at) <= now);
    await Promise.all(stale.map((t) => supabaseRequest('obfvg_bridge_trade_ideas', {
      method: 'PATCH', query: { id: `eq.${t.id}` }, body: { status: 'EXPIRED', expired_at: new Date().toISOString(), updated_at: new Date().toISOString(), error_message: 'Expired before MT5 poll.' }
    })));

    let trade = null;
    for (const t of rows) {
      if (stale.some((x) => x.id === t.id)) continue;
      if (!symbolMatches(t.symbol, requestedSymbol)) continue;
      const validation = validatePendingTradeNumbers(t);
      if (!validation.ok) {
        await rejectBridgeTrade(t, validation.reason);
        continue;
      }
      trade = t;
      break;
    }

    if (!trade) {
      return response(200, { ok: true, app_name: 'XAUUSD OB/FVG Sweep Auto Engine', auto_enabled: autoEnabled, test_mode: settings.test_mode, trade: null, settings });
    }

    const seenPatch = { status: 'SEEN', seen_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    const seen = await supabaseRequest('obfvg_bridge_trade_ideas', { method: 'PATCH', query: { id: `eq.${trade.id}` }, body: seenPatch });
    if (!seen.ok) return response(500, { ok: false, error: seen.error, auto_enabled: autoEnabled });
    trade = { ...trade, ...seenPatch };

    return response(200, {
      ok: true,
      app_name: 'XAUUSD OB/FVG Sweep Auto Engine',
      auto_enabled: autoEnabled,
      test_mode: settings.test_mode,
      magic_number: settings.magic_number,
      expiry_minutes: Number(trade.expiry_minutes || settings.pending_expiry_minutes),
      lot_size: round(trade.lot_size || settings.effective_lot_size || settings.fixed_lot_size, 2),
      trade
    });
  } catch (error) {
    return response(500, { ok: false, error: error.message || String(error) });
  }
};
