import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { container } from '../cosmos';

const DEFAULT_DEVICE = 'temp-sensor-device-1';

export async function latest(
  req: HttpRequest,
  ctx: InvocationContext
): Promise<HttpResponseInit> {
  const deviceId = req.query.get('deviceId') ?? DEFAULT_DEVICE;

  const querySpec = {
    query: `SELECT TOP 1
              c.Body.device_id,
              c.Body.temperature,
              c.Body.humidity,
              c.Body.pressure,
              c.Body.gas_resistance,
              c._ts
            FROM c
            WHERE c.SystemProperties["iothub-connection-device-id"] = @deviceId
            ORDER BY c._ts DESC`,
    parameters: [{ name: '@deviceId', value: deviceId }]
  };

  try {
    const { resources } = await container.items.query(querySpec).fetchAll();
    return {
      status: 200,
      jsonBody: resources[0] ?? null,
      headers: { 'Cache-Control': 'no-store' }
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    ctx.error('latest query failed', message);
    return { status: 500, jsonBody: { error: message } };
  }
}

app.http('latest', {
  route: 'latest',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: latest
});
