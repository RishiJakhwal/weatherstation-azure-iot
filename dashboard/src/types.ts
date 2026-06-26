export interface Reading {
  device_id?: string;
  temperature: number;
  humidity: number;
  pressure: number;
  gas_resistance: number;
  _ts: number;
}

export interface HistoryResponse {
  window: string;
  count: number;
  points: Reading[];
}

export type WindowKey = '1h' | '24h' | '7d';
