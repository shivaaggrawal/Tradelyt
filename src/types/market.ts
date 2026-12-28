export type Timeframe = "1m" | "5m" | "1d";

export type TimelineRange = "1D" | "1W" | "1M" | "3M" | "6M" | "1Y" | "MAX";

export const TIMELINE_OPTIONS: TimelineRange[] = [
  "1D",
  "1W",
  "1M",
  "3M",
  "6M",
  "1Y",
  "MAX",
];

export const TIMELINE_TIMEFRAME_MAP: Record<TimelineRange, "1m" | "1d"> = {
  "1D": "1m",
  "1W": "1m",
  "1M": "1m",
  "3M": "1d",
  "6M": "1d",
  "1Y": "1d",
  MAX: "1d",
};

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

export type ProductType = "DELIVERY" | "INTRADAY";

export type PositionDirection = "LONG" | "SHORT";

export type OrderSide = "BUY" | "SELL";

export type OrderAction = "BUY" | "SELL" | "SHORT_SELL" | "SHORT_BUY";

export const INTRADAY_LEVERAGE = 4;

export interface TradeMarker {
  time: number;
  side: OrderSide;
  action?: OrderAction;
  price: number;
  quantity: number;
}

export interface PaperWallet {
  id: string;
  user_id?: string | null;
  session_id?: string | null;
  cash_balance: number;
  updated_at: string;
}

export interface PaperPosition {
  user_id?: string | null;
  session_id?: string | null;
  symbol: string;
  product_type: ProductType;
  direction: PositionDirection;
  quantity: number;
  avg_price: number;
  margin_used: number;
}

export interface PaperOrder {
  id: number;
  user_id?: string | null;
  session_id?: string | null;
  symbol: string;
  trading_date: string;
  product_type: ProductType;
  side: OrderSide;
  order_action: OrderAction;
  leverage: number;
  quantity: number;
  price: number;
  realized_pnl: number;
  candle_timestamp: number;
  created_at: string;
}

export interface PendingLimitOrder {
  id: string;
  symbol: string;
  productType: ProductType;
  side: OrderSide;
  quantity: number;
  targetPrice: number;
}
