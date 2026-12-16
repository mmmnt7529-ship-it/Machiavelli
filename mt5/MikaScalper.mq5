//+------------------------------------------------------------------+
//| MikaScalper.mq5                                                  |
//| Expert Advisor: opens one trade at a time on the chart symbol,   |
//| closes it at +TakeProfitUSD or -StopLossUSD (account currency).  |
//| No profit is guaranteed. Test on a DEMO account first.           |
//+------------------------------------------------------------------+
#property version   "1.00"
#property strict
#include <Trade/Trade.mqh>

//--- settings
input double          InpLots            = 0.01;      // Lot size
input double          InpTakeProfitUSD   = 1.00;      // Close in profit at (USD)
input double          InpStopLossUSD     = 0.50;      // Close in loss at (USD)
input ENUM_TIMEFRAMES InpTF              = PERIOD_M5; // Signal timeframe
input int             InpFastEMA         = 9;         // Fast EMA
input int             InpSlowEMA         = 21;        // Slow EMA
input int             InpMaxSpreadPoints = 40;        // Skip entry if spread is wider (points)
input int             InpMaxTradesPerDay = 20;        // Max new trades per day
input double          InpMaxDailyLossUSD = 5.00;      // Stop trading today after this loss (USD)
input int             InpCooldownSec     = 60;        // Wait after a trade closes (seconds)
input bool            InpAllowBuy        = true;      // Allow buys
input bool            InpAllowSell       = true;      // Allow sells
input long            InpMagic           = 7529001;   // Magic number (this EA's trades)

CTrade   trade;
int      hFast = INVALID_HANDLE, hSlow = INVALID_HANDLE;
datetime lastBar = 0;
datetime lastCloseTime = 0;

//+------------------------------------------------------------------+
int OnInit()
{
   if(InpTakeProfitUSD <= 0 || InpStopLossUSD <= 0 || InpLots <= 0)
   {
      Print("MikaScalper: TP, SL and lots must be > 0");
      return INIT_PARAMETERS_INCORRECT;
   }
   hFast = iMA(_Symbol, InpTF, InpFastEMA, 0, MODE_EMA, PRICE_CLOSE);
   hSlow = iMA(_Symbol, InpTF, InpSlowEMA, 0, MODE_EMA, PRICE_CLOSE);
   if(hFast == INVALID_HANDLE || hSlow == INVALID_HANDLE)
   {
      Print("MikaScalper: cannot create EMA indicators");
      return INIT_FAILED;
   }
   trade.SetExpertMagicNumber(InpMagic);
   trade.SetDeviationInPoints(20);
   trade.SetTypeFillingBySymbol(_Symbol);
   Print("MikaScalper started on ", _Symbol, ": TP $", DoubleToString(InpTakeProfitUSD, 2),
         ", SL $", DoubleToString(InpStopLossUSD, 2), ", lots ", DoubleToString(InpLots, 2));
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   if(hFast != INVALID_HANDLE) IndicatorRelease(hFast);
   if(hSlow != INVALID_HANDLE) IndicatorRelease(hSlow);
}

//+------------------------------------------------------------------+
//| Lot size rounded to what the broker accepts                       |
//+------------------------------------------------------------------+
double NormalLots(double lots)
{
   double mn = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double mx = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   double st = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   if(st <= 0) st = 0.01;
   lots = MathFloor(lots / st + 1e-9) * st;
   return MathMax(mn, MathMin(mx, lots));
}

//+------------------------------------------------------------------+
//| Price distance that equals `money` for `lots`                     |
//+------------------------------------------------------------------+
double MoneyToDistance(double money, double lots)
{
   double tv = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double ts = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(tv <= 0 || ts <= 0 || lots <= 0) return 0;
   return money / (lots * tv) * ts;
}

//+------------------------------------------------------------------+
//| Today's closed result and number of trades opened (this EA only) |
//+------------------------------------------------------------------+
void TodayStats(double &pnl, int &opened)
{
   pnl = 0; opened = 0;
   MqlDateTime t; TimeToStruct(TimeCurrent(), t);
   t.hour = 0; t.min = 0; t.sec = 0;
   if(!HistorySelect(StructToTime(t), TimeCurrent() + 60)) return;
   int n = HistoryDealsTotal();
   for(int i = 0; i < n; i++)
   {
      ulong d = HistoryDealGetTicket(i);
      if(d == 0) continue;
      if(HistoryDealGetString(d, DEAL_SYMBOL) != _Symbol) continue;
      if(HistoryDealGetInteger(d, DEAL_MAGIC) != InpMagic) continue;
      long entry = HistoryDealGetInteger(d, DEAL_ENTRY);
      if(entry == DEAL_ENTRY_IN) opened++;
      pnl += HistoryDealGetDouble(d, DEAL_PROFIT)
           + HistoryDealGetDouble(d, DEAL_SWAP)
           + HistoryDealGetDouble(d, DEAL_COMMISSION);
   }
}

//+------------------------------------------------------------------+
//| Close our positions that reached +TP$ or -SL$                     |
//| Returns true if one of our positions is still open               |
//+------------------------------------------------------------------+
bool ManagePositions()
{
   bool open = false;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(tk == 0) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagic) continue;
      double p = PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);
      if(p >= InpTakeProfitUSD || p <= -InpStopLossUSD)
      {
         if(trade.PositionClose(tk))
         {
            lastCloseTime = TimeCurrent();
            PrintFormat("MikaScalper: closed #%I64u at %.2f USD", tk, p);
            continue;
         }
         PrintFormat("MikaScalper: close failed #%I64u, error %d", tk, GetLastError());
      }
      open = true;
   }
   return open;
}

//+------------------------------------------------------------------+
//| Entry signal on the last CLOSED bar: 1 buy, -1 sell, 0 nothing   |
//+------------------------------------------------------------------+
int Signal()
{
   double f[2], s[2], c[2];
   if(CopyBuffer(hFast, 0, 1, 2, f) != 2) return 0;
   if(CopyBuffer(hSlow, 0, 1, 2, s) != 2) return 0;
   if(CopyClose(_Symbol, InpTF, 1, 2, c) != 2) return 0;
   // arrays are oldest-first: index 1 = last closed bar
   if(InpAllowBuy  && f[1] > s[1] && c[1] > f[1] && f[1] > f[0]) return 1;
   if(InpAllowSell && f[1] < s[1] && c[1] < f[1] && f[1] < f[0]) return -1;
   return 0;
}

//+------------------------------------------------------------------+
void OpenTrade(int dir)
{
   double lots = NormalLots(InpLots);
   double dTP  = MoneyToDistance(InpTakeProfitUSD, lots);
   double dSL  = MoneyToDistance(InpStopLossUSD, lots);
   if(dTP <= 0 || dSL <= 0) { Print("MikaScalper: no tick value, skip"); return; }

   int    digits = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   double point  = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   double minDist = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * point;

   MqlTick tk;
   if(!SymbolInfoTick(_Symbol, tk)) return;

   // Backup stops on the broker's server (in case the terminal goes offline).
   double sl = 0, tp = 0;
   if(dir > 0)
   {
      if(dSL > minDist) sl = NormalizeDouble(tk.ask - dSL, digits);
      if(dTP > minDist) tp = NormalizeDouble(tk.ask + dTP, digits);
      if(!trade.Buy(lots, _Symbol, 0, sl, tp, "MikaScalper"))
         PrintFormat("MikaScalper: buy failed, %d %s", trade.ResultRetcode(), trade.ResultRetcodeDescription());
   }
   else
   {
      if(dSL > minDist) sl = NormalizeDouble(tk.bid + dSL, digits);
      if(dTP > minDist) tp = NormalizeDouble(tk.bid - dTP, digits);
      if(!trade.Sell(lots, _Symbol, 0, sl, tp, "MikaScalper"))
         PrintFormat("MikaScalper: sell failed, %d %s", trade.ResultRetcode(), trade.ResultRetcodeDescription());
   }
}

//+------------------------------------------------------------------+
void OnTick()
{
   // 1) Always manage open trades first (every tick).
   if(ManagePositions()) return;   // one trade at a time

   // 2) New entries only once per new bar.
   datetime bar = iTime(_Symbol, InpTF, 0);
   if(bar == 0 || bar == lastBar) return;
   lastBar = bar;

   if(TimeCurrent() - lastCloseTime < InpCooldownSec) return;
   if(!TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) || !MQLInfoInteger(MQL_TRADE_ALLOWED)) return;

   long spread = SymbolInfoInteger(_Symbol, SYMBOL_SPREAD);
   if(spread > InpMaxSpreadPoints) return;

   double pnl; int opened;
   TodayStats(pnl, opened);
   if(pnl <= -InpMaxDailyLossUSD) return;
   if(opened >= InpMaxTradesPerDay) return;

   int dir = Signal();
   if(dir != 0) OpenTrade(dir);
}
//+------------------------------------------------------------------+
