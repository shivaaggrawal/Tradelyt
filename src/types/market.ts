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

export interface TradeMarker {
  time: number;
  side: "BUY" | "SELL";
  price: number;
  quantity: number;
}
