export type Timeframe = "1m" | "5m" | "1d";

export interface Stock {
  symbol: string;
  name: string;
  exchange: string;
}

export interface Candle {
  time: number; // Unix seconds (UTC)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trading_date?: string;
}

export type OrderSide = "BUY" | "SELL";

export interface TradeMarker {
  time: number;
  side: OrderSide;
  price: number;
  quantity: number;
}

export interface PaperWallet {
  id: string;
  session_id: string;
  cash_balance: number;
  updated_at: string;
}

export interface PaperPosition {
  session_id: string;
  symbol: string;
  quantity: number;
  avg_price: number;
}

export interface PaperOrder {
  id: number;
  session_id: string;
  symbol: string;
  trading_date: string;
  side: OrderSide;
  quantity: number;
  price: number;
  candle_timestamp: number;
  created_at: string;
}

export interface PendingLimitOrder {
  id: string;
  symbol: string;
  side: OrderSide;
  quantity: number;
  targetPrice: number;
}
