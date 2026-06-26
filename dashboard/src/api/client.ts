import type { Reading, HistoryResponse, WindowKey } from '../types';

const DEFAULT_DEVICE = 'temp-sensor-device-1';

export async function fetchLatest(deviceId = DEFAULT_DEVICE): Promise<Reading | null> {
  const res = await fetch(`/api/latest?deviceId=${encodeURIComponent(deviceId)}`);
  if (!res.ok) throw new Error(`latest failed: ${res.status}`);
  return res.json();
}

export async function fetchHistory(
  window: WindowKey,
  deviceId = DEFAULT_DEVICE
): Promise<HistoryResponse> {
  const res = await fetch(
    `/api/history?deviceId=${encodeURIComponent(deviceId)}&window=${window}`
  );
  if (!res.ok) throw new Error(`history failed: ${res.status}`);
  return res.json();
}
