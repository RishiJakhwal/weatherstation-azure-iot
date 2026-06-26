# BME688 Weather Station Dashboard

React + Vite + TypeScript dashboard that visualizes BME688 telemetry stored in Azure Cosmos DB (routed there from Azure IoT Hub).

```
dashboard/
├── api/                       # Azure Functions (Node 20, TypeScript, v4 model)
│   ├── src/
│   │   ├── cosmos.ts          # Cosmos client singleton
│   │   └── functions/
│   │       ├── latest.ts      # GET /api/latest?deviceId=...
│   │       └── history.ts     # GET /api/history?deviceId=...&window=1h|24h|7d
│   ├── host.json
│   ├── package.json
│   ├── tsconfig.json
│   └── local.settings.json.template
├── src/                       # React app
│   ├── api/client.ts
│   ├── components/
│   │   ├── ReadingCard.tsx
│   │   └── TimeSeriesChart.tsx
│   ├── App.tsx
│   ├── App.css
│   ├── main.tsx
│   └── types.ts
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
└── staticwebapp.config.json
```

## Prerequisites

- Node.js 20+
- Azure Functions Core Tools v4 (`npm i -g azure-functions-core-tools@4 --unsafe-perm true`)
- Cosmos DB key for the `temp-sensor-cosmos-db` account (Portal → Keys → Primary Key)

## Local development

### 1. Configure the Functions API

```powershell
cd dashboard\api
Copy-Item local.settings.json.template local.settings.json
# Edit local.settings.json and paste your Cosmos primary key into COSMOS_KEY
npm install
npm run build
npm start          # Starts func host on http://localhost:7071
```

Quick smoke test:
```
http://localhost:7071/api/latest
http://localhost:7071/api/history?window=1h
```

### 2. Start the React app (in a second terminal)

```powershell
cd dashboard
npm install
npm run dev        # http://localhost:5173 — proxies /api/* to localhost:7071
```

Open <http://localhost:5173>.

## Deploy to Azure Static Web Apps (free tier)

Static Web Apps hosts the React build **and** the Azure Functions API together for free, with a single GitHub Actions deployment.

1. Push this folder to a GitHub repo (can be a subfolder).
2. Azure Portal → Create resource → **Static Web App**.
   - Plan: **Free**
   - Source: GitHub → select your repo/branch
   - Build presets: **React**
   - App location: `dashboard`
   - Api location: `dashboard/api`
   - Output location: `dist`
3. Azure auto-generates `.github/workflows/azure-static-web-apps-*.yml` and a deployment token secret.
4. After the first deployment, set the API app settings:
   Static Web App → **Configuration** → add:
   - `COSMOS_ENDPOINT` = `https://temp-sensor-cosmos-db.documents.azure.com:443/`
   - `COSMOS_KEY` = `<primary key>`
   - `COSMOS_DATABASE` = `WeatherStation`
   - `COSMOS_CONTAINER` = `bme688_telemetry`

## API reference

### GET `/api/latest?deviceId={id}`

Returns the most recent reading for the device:
```json
{
  "device_id": "temp-sensor-device-1",
  "temperature": 27.31,
  "humidity": 51.98,
  "pressure": 993.69,
  "gas_resistance": 26.16,
  "_ts": 1782170408
}
```

### GET `/api/history?deviceId={id}&window=1h|24h|7d`

Returns a time-ordered array of readings within the window:
```json
{
  "window": "1h",
  "count": 360,
  "points": [
    { "temperature": 27.1, "humidity": 51.4, "pressure": 993.7, "gas_resistance": 25.9, "_ts": 1782168000 },
    ...
  ]
}
```

## Notes on the Cosmos document shape

IoT Hub routing produces documents like:
```json
{
  "id": "...",
  "device_id": "temp-sensor-device-1-2026-06",   // synthetic PK from template {deviceid}-{YYYY}-{MM}
  "SystemProperties": {
    "iothub-connection-device-id": "temp-sensor-device-1",
    "iothub-enqueuedtime": "2026-06-22T23:04:19Z",
    ...
  },
  "Body": {
    "device_id": "temp-sensor-device-1",
    "temperature": 27.31,
    ...
  },
  "_ts": 1782170408
}
```

The API queries filter on `SystemProperties["iothub-connection-device-id"]` (the real device id) rather than the top-level `device_id` (which holds the synthetic partition key).

## Cost notes (free-tier friendly)

- **Static Web Apps Free**: hosts site + bundled Functions; 100 GB egress/mo.
- **Cosmos DB Free tier**: 1000 RU/s and 25 GB free per account.
- Queries are cross-partition (small scale, fine). For higher volume, narrow scans by passing the synthetic PK explicitly in `partitionKey` on the request options.
