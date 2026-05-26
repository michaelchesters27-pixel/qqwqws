OBFVGBridgeEA v1.01 MT5 fix

This fixes the MT5 symbol issue where the EA could receive scanner/data symbol XAU/USD and try to select it in MT5.

Install steps:
1. Copy mt5/OBFVGBridgeEA.mq5 into MT5: File > Open Data Folder > MQL5 > Experts.
2. Open MetaEditor, open OBFVGBridgeEA.mq5, click Compile.
3. In MT5, remove the old EA from the chart and attach the new one.
4. Inputs:
   BridgeBaseUrl = https://obfvgxauusdautoengine.netlify.app
   BridgeApiToken = your Netlify BRIDGE_API_KEY
   SymbolOverride = XAUUSD
   FixedLot = 0.01
   MagicNumber = 270528
5. Make sure Tools > Options > Expert Advisors includes WebRequest URL:
   https://obfvgxauusdautoengine.netlify.app
