import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { container } from '../cosmos';

const DEFAULT_DEVICE = 'temp-sensor-device-1';

const WINDOW_SECONDS: Record<string, number> = {
  '1h': 60 * 60,
  '24h': 24 * 60 * 60,
  '7d': 7 * 24 * 60 * 60
};

export async function history(
  req: HttpRequest,
  ctx: InvocationContext
): Promise<HttpResponseInit> {
  const deviceId = req.query.get('deviceId') ?? DEFAULT_DEVICE;
  const windowKey = req.query.get('window') ?? '1h';
  const windowSec = WINDOW_SECONDS[windowKey] ?? WINDOW_SECONDS['1h'];
  const sinceTs = Math.floor(Date.now() / 1000) - windowSec;

  const querySpec = {
    query: `SELECT
              c.Body.temperature,
              c.Body.humidity,
              c.Body.pressure,
              c.Body.gas_resistance,
              c._ts
            FROM c
            WHERE c.SystemProperties["iothub-connection-device-id"] = @deviceId
              AND c._ts >= @sinceTs
            ORDER BY c._ts ASC`,
    parameters: [
      { name: '@deviceId', value: deviceId },
      { name: '@sinceTs', value: sinceTs }
    ]
  };

  try {
    const { resources } = await container.items.query(querySpec).fetchAll();
    return {
      status: 200,
      jsonBody: {
        window: windowKey,
        count: resources.length,
        points: resources
      },
      headers: { 'Cache-Control': 'no-store' }
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    ctx.error('history query failed', message);
    return { status: 500, jsonBody: { error: message } };
  }
}

app.http('history', {
  route: 'history',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: history
});
