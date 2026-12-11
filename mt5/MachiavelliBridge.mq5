//+------------------------------------------------------------------+
//|  MachiavelliBridge.mq5                                           |
//|  جسر بين حساب XS على MetaTrader 5 وسيرفر Machiavelli             |
//|  - يرفع الشموع (M15,H1,H4,D1) وحالة الحساب للسيرفر               |
//|  - يستلم الأوامر اللي وافقت عليها من تليجرام وينفذها             |
//|  - يحسب اللوت من نسبة المخاطرة ومسافة الوقف (حسب مواصفات XS)     |
//|                                                                  |
//|  مهم: Tools > Options > Expert Advisors > Allow WebRequest        |
//|       وأضف رابط السيرفر (مثلاً https://xxx.up.railway.app)       |
//+------------------------------------------------------------------+
#property strict
#property version   "1.00"
#include <Trade\Trade.mqh>

input string ServerURL        = "https://your-app.up.railway.app"; // رابط السيرفر بدون / في الآخر
input string EAToken          = "";                                // نفس EA_TOKEN في السيرفر
input string Symbols          = "XAUUSD,EURUSD,GBPUSD,US30";       // نفس SYMBOLS في السيرفر
input string SymbolSuffix     = "";                                // لو رموز XS عندها لاحقة مثل .x أو m
input int    SyncSeconds      = 10;   // كل كام ثانية يسأل عن أوامر جديدة
input int    CandleSyncSeconds= 60;   // كل كام ثانية يرفع الشموع
input int    BarsToSend       = 250;
input long   MagicNumber      = 777001;
input int    DeviationPoints  = 30;
input double MaxRiskPercent   = 2.0;  // سقف أمان محلي: يرفض أي أمر بمخاطرة أعلى

CTrade   trade;
string   g_symbols[];
datetime g_lastCandleSync = 0;
ENUM_TIMEFRAMES g_tfs[]   = {PERIOD_M15, PERIOD_H1, PERIOD_H4, PERIOD_D1};
string          g_tfNames[] = {"M15", "H1", "H4", "D1"};

//+------------------------------------------------------------------+
int OnInit()
{
   if(EAToken == "") { Print("EAToken فاضي"); return INIT_PARAMETERS_INCORRECT; }
   int n = StringSplit(Symbols, ',', g_symbols);
   for(int i = 0; i < n; i++)
   {
      StringTrimLeft(g_symbols[i]); StringTrimRight(g_symbols[i]);
      if(!SymbolSelect(BrokerSymbol(g_symbols[i]), true))
         PrintFormat("تحذير: الرمز %s مش موجود عند البروكر", BrokerSymbol(g_symbols[i]));
   }
   trade.SetExpertMagicNumber(MagicNumber);
   trade.SetDeviationInPoints(DeviationPoints);
   trade.SetTypeFillingBySymbol(BrokerSymbol(g_symbols[0]));
   EventSetTimer(MathMax(SyncSeconds, 3));
   Print("Machiavelli bridge started");
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason) { EventKillTimer(); }

string BrokerSymbol(const string base) { return base + SymbolSuffix; }

//+------------------------------------------------------------------+
//| JSON helpers                                                     |
//+------------------------------------------------------------------+
string JStr(const string s)
{
   string r = s;
   StringReplace(r, "\\", "\\\\");
   StringReplace(r, "\"", "\\\"");
   return "\"" + r + "\"";
}
string JNum(const double v, const int digits) { return DoubleToString(v, digits); }

string AccountJson()
{
   string j = "{\"balance\":" + JNum(AccountInfoDouble(ACCOUNT_BALANCE), 2)
            + ",\"equity\":"  + JNum(AccountInfoDouble(ACCOUNT_EQUITY), 2)
            + ",\"currency\":" + JStr(AccountInfoString(ACCOUNT_CURRENCY))
            + ",\"positions\":[";
   int total = PositionsTotal();
   for(int i = 0; i < total; i++)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0) continue;
      string sym = PositionGetString(POSITION_SYMBOL);
      int d = (int)SymbolInfoInteger(sym, SYMBOL_DIGITS);
      if(i > 0) j += ",";
      j += "{\"ticket\":" + IntegerToString((long)ticket)
         + ",\"symbol\":" + JStr(sym)
         + ",\"type\":" + JStr(PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY ? "BUY" : "SELL")
         + ",\"volume\":" + JNum(PositionGetDouble(POSITION_VOLUME), 2)
         + ",\"open\":" + JNum(PositionGetDouble(POSITION_PRICE_OPEN), d)
         + ",\"sl\":" + JNum(PositionGetDouble(POSITION_SL), d)
         + ",\"tp\":" + JNum(PositionGetDouble(POSITION_TP), d)
         + ",\"profit\":" + JNum(PositionGetDouble(POSITION_PROFIT), 2)
         + ",\"magic\":" + IntegerToString(PositionGetInteger(POSITION_MAGIC)) + "}";
   }
   j += "],\"spreads\":{";
   for(int i = 0; i < ArraySize(g_symbols); i++)
   {
      if(i > 0) j += ",";
      j += JStr(g_symbols[i]) + ":" + IntegerToString(SymbolInfoInteger(BrokerSymbol(g_symbols[i]), SYMBOL_SPREAD));
   }
   return j + "}}";
}

string CandlesJson()
{
   string j = "{";
   for(int s = 0; s < ArraySize(g_symbols); s++)
   {
      string sym = BrokerSymbol(g_symbols[s]);
      int d = (int)SymbolInfoInteger(sym, SYMBOL_DIGITS);
      if(s > 0) j += ",";
      j += JStr(g_symbols[s]) + ":{";
      for(int t = 0; t < ArraySize(g_tfs); t++)
      {
         MqlRates rates[];
         int got = CopyRates(sym, g_tfs[t], 0, BarsToSend, rates); // الأقدم أولاً
         if(t > 0) j += ",";
         j += JStr(g_tfNames[t]) + ":[";
         for(int k = 0; k < got; k++)
         {
            if(k > 0) j += ",";
            j += "{\"t\":" + IntegerToString((long)rates[k].time)
               + ",\"o\":" + JNum(rates[k].open, d) + ",\"h\":" + JNum(rates[k].high, d)
               + ",\"l\":" + JNum(rates[k].low, d)  + ",\"c\":" + JNum(rates[k].close, d)
               + ",\"v\":" + IntegerToString((long)rates[k].tick_volume) + "}";
         }
         j += "]";
      }
      j += "}";
   }
   return j + "}";
}

//+------------------------------------------------------------------+
//| HTTP                                                             |
//+------------------------------------------------------------------+
bool Post(const string path, const string body, string &response)
{
   char data[], result[];
   string resHeaders;
   StringToCharArray(body, data, 0, StringLen(body), CP_UTF8);
   string headers = "Content-Type: application/json\r\nX-EA-Token: " + EAToken + "\r\n";
   ResetLastError();
   int code = WebRequest("POST", ServerURL + path, headers, 15000, data, result, resHeaders);
   if(code == -1)
   {
      PrintFormat("WebRequest error %d - اتأكد إن الرابط مضاف في Allow WebRequest", GetLastError());
      return false;
   }
   response = CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);
   if(code != 200) { PrintFormat("HTTP %d: %s", code, response); return false; }
   return true;
}

void Report(const string id, bool ok, ulong ticket, double price, double volume, const string err)
{
   string body = "{\"id\":" + JStr(id) + ",\"ok\":" + (ok ? "true" : "false")
               + ",\"ticket\":" + IntegerToString((long)ticket)
               + ",\"price\":" + DoubleToString(price, 5)
               + ",\"volume\":" + DoubleToString(volume, 2)
               + ",\"error\":" + JStr(err) + "}";
   string resp;
   Post("/ea/report", body, resp);
}

//+------------------------------------------------------------------+
//| حساب اللوت من المخاطرة                                          |
//+------------------------------------------------------------------+
double CalcLots(const string sym, double entry, double sl, double riskPct)
{
   double tickValue = SymbolInfoDouble(sym, SYMBOL_TRADE_TICK_VALUE_LOSS);
   if(tickValue <= 0) tickValue = SymbolInfoDouble(sym, SYMBOL_TRADE_TICK_VALUE);
   double tickSize  = SymbolInfoDouble(sym, SYMBOL_TRADE_TICK_SIZE);
   double dist = MathAbs(entry - sl);
   if(tickValue <= 0 || tickSize <= 0 || dist <= 0) return 0;

   double riskMoney  = AccountInfoDouble(ACCOUNT_BALANCE) * riskPct / 100.0;
   double lossPerLot = dist / tickSize * tickValue;
   double lots = riskMoney / lossPerLot;

   double step = SymbolInfoDouble(sym, SYMBOL_VOLUME_STEP);
   double vmin = SymbolInfoDouble(sym, SYMBOL_VOLUME_MIN);
   double vmax = SymbolInfoDouble(sym, SYMBOL_VOLUME_MAX);
   lots = MathFloor(lots / step) * step;          // تقريب لتحت: عمرنا ما نزود المخاطرة
   if(lots < vmin) return 0;                       // الوقف أوسع من الحساب يستحمل
   return NormalizeDouble(MathMin(lots, vmax), 2);
}

//+------------------------------------------------------------------+
//| تنفيذ أمر واحد                                                    |
//| fields: id|symbol|action|type|entry|sl|tp|risk|max_slippage      |
//+------------------------------------------------------------------+
void Execute(const string line)
{
   string f[];
   if(StringSplit(line, '|', f) != 9) { Print("سطر أمر غير صالح: ", line); return; }
   string id = f[0], sym = BrokerSymbol(f[1]), action = f[2], otype = f[3];
   int    d  = (int)SymbolInfoInteger(sym, SYMBOL_DIGITS);
   double entry = NormalizeDouble(StringToDouble(f[4]), d);
   double sl    = NormalizeDouble(StringToDouble(f[5]), d);
   double tp    = NormalizeDouble(StringToDouble(f[6]), d);
   double risk  = StringToDouble(f[7]);
   double slip  = StringToDouble(f[8]);
   bool   buy   = (action == "BUY");

   if(risk <= 0 || risk > MaxRiskPercent) { Report(id, false, 0, 0, 0, "risk_percent خارج الحد المسموح محلياً"); return; }
   if(!SymbolInfoInteger(sym, SYMBOL_TRADE_MODE)) { Report(id, false, 0, 0, 0, "التداول مقفول على " + sym); return; }

   double ask = SymbolInfoDouble(sym, SYMBOL_ASK), bid = SymbolInfoDouble(sym, SYMBOL_BID);
   double mkt = buy ? ask : bid;
   trade.SetTypeFillingBySymbol(sym);
   string comment = "MCV " + id;
   bool ok = false;

   if(otype == "MARKET")
   {
      if(slip > 0 && MathAbs(mkt - entry) > slip)
      { Report(id, false, 0, mkt, 0, StringFormat("السعر اتحرك: %.5f بعيد عن الدخول %.5f", mkt, entry)); return; }
      double lots = CalcLots(sym, mkt, sl, risk);
      if(lots <= 0) { Report(id, false, 0, 0, 0, "اللوت المحسوب أقل من الحد الأدنى"); return; }
      ok = buy ? trade.Buy(lots, sym, 0, sl, tp, comment) : trade.Sell(lots, sym, 0, sl, tp, comment);
   }
   else
   {
      double lots = CalcLots(sym, entry, sl, risk);
      if(lots <= 0) { Report(id, false, 0, 0, 0, "اللوت المحسوب أقل من الحد الأدنى"); return; }
      if(otype == "LIMIT")
      {
         if(buy  && entry >= ask) { Report(id, false, 0, ask, 0, "Buy Limit لازم يكون تحت السعر"); return; }
         if(!buy && entry <= bid) { Report(id, false, 0, bid, 0, "Sell Limit لازم يكون فوق السعر"); return; }
         ok = buy ? trade.BuyLimit(lots, entry, sym, sl, tp, ORDER_TIME_GTC, 0, comment)
                  : trade.SellLimit(lots, entry, sym, sl, tp, ORDER_TIME_GTC, 0, comment);
      }
      else if(otype == "STOP")
      {
         if(buy  && entry <= ask) { Report(id, false, 0, ask, 0, "Buy Stop لازم يكون فوق السعر"); return; }
         if(!buy && entry >= bid) { Report(id, false, 0, bid, 0, "Sell Stop لازم يكون تحت السعر"); return; }
         ok = buy ? trade.BuyStop(lots, entry, sym, sl, tp, ORDER_TIME_GTC, 0, comment)
                  : trade.SellStop(lots, entry, sym, sl, tp, ORDER_TIME_GTC, 0, comment);
      }
   }

   uint rc = trade.ResultRetcode();
   if(ok && (rc == TRADE_RETCODE_DONE || rc == TRADE_RETCODE_PLACED || rc == TRADE_RETCODE_DONE_PARTIAL))
   {
      ulong ticket = trade.ResultOrder();
      if(ticket == 0) ticket = trade.ResultDeal();
      Report(id, true, ticket, trade.ResultPrice() > 0 ? trade.ResultPrice() : entry, trade.ResultVolume(), "");
   }
   else
      Report(id, false, 0, 0, 0, StringFormat("retcode %u: %s", rc, trade.ResultRetcodeDescription()));
}

//+------------------------------------------------------------------+
void OnTimer()
{
   string body = "{\"account\":" + AccountJson();
   if(TimeCurrent() - g_lastCandleSync >= CandleSyncSeconds)
   {
      body += ",\"candles\":" + CandlesJson();
      g_lastCandleSync = TimeCurrent();
   }
   body += "}";

   string resp;
   if(!Post("/ea/sync?format=text", body, resp)) return;

   string lines[];
   int n = StringSplit(resp, '\n', lines);
   if(n == 0 || lines[0] != "OK") return;
   for(int i = 1; i < n; i++)
      if(StringLen(lines[i]) > 0) Execute(lines[i]);
}
//+------------------------------------------------------------------+
