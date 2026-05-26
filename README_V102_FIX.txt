XAUUSD OB/FVG Sweep Auto Engine V1.02 Fix

What this fixes:
- Stops the bridge from sending invalid zero-price ideas to MT5.
- Server-side validates every pending trade before MT5 can poll it.
- Blocks BUY ideas unless SL < Entry < TP.
- Blocks SELL ideas unless TP < Entry < SL.
- Rejects bad bridge rows and logs the reason instead of repeatedly sending them to MT5.
- Adds cleanup endpoint:
  /.netlify/functions/bridge-cleanup

After deploy:
1. Deploy this ZIP to the same Netlify site.
2. Keep MT5 EA attached.
3. Open this link once:
   https://YOUR-SITE.netlify.app/.netlify/functions/bridge-cleanup
   or:
   https://YOUR-SITE.netlify.app/api/bridge-cleanup
4. The cleanup should return ok:true and show changed rows if any bad bridge rows existed.
5. Then the EA should stop receiving zero-price invalid ideas.

Use mode=all only if you want to cancel every active bridge row:
https://YOUR-SITE.netlify.app/api/bridge-cleanup?mode=all
