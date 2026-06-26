# ESP32 BME688 Weather Station — End-to-End on Azure IoT

[![Azure](https://img.shields.io/badge/Azure-0078D4?logo=microsoftazure&logoColor=white)](https://azure.microsoft.com)
[![IoT Hub](https://img.shields.io/badge/Azure_IoT_Hub-0078D4?logo=azureiotedge&logoColor=white)](https://azure.microsoft.com/services/iot-hub/)
[![Cosmos DB](https://img.shields.io/badge/Cosmos_DB-3F51B5?logo=microsoftazure&logoColor=white)](https://azure.microsoft.com/services/cosmos-db/)
[![Static Web Apps](https://img.shields.io/badge/Static_Web_Apps-0078D4?logo=microsoftazure&logoColor=white)](https://azure.microsoft.com/services/app-service/static/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![Node](https://img.shields.io/badge/Node-20-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![ESP32](https://img.shields.io/badge/ESP32-Arduino-E7352C?logo=espressif&logoColor=white)](https://www.espressif.com)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](#license)

A complete, production-style IoT pipeline built around an ESP32 + Bosch BME688 environmental sensor: zero-touch device provisioning, telemetry routing to Cosmos DB, and a React dashboard hosted on Azure Static Web Apps.

> **Tech stack:** Embedded C/C++ (Arduino, azure-sdk-for-c) · Azure IoT Hub · Azure DPS · Azure Cosmos DB (SQL API) · Azure Static Web Apps · Azure Functions (Node 20 + TypeScript) · React 18 + Vite + TypeScript · Recharts

---

## Table of contents

- [Architecture](#architecture)
- [Repository layout](#repository-layout)
- [Prerequisites](#prerequisites)
- [Azure setup](#azure-setup)
  - [1. Resource group](#1-resource-group)
  - [2. Cosmos DB account, database, container](#2-cosmos-db-account-database-container)
  - [3. IoT Hub](#3-iot-hub)
  - [4. Device Provisioning Service (DPS)](#4-device-provisioning-service-dps)
  - [5. IoT Hub → Cosmos DB routing](#5-iot-hub--cosmos-db-routing)
- [Device firmware](#device-firmware)
- [Dashboard (web app + API)](#dashboard-web-app--api)
  - [Local development](#local-development)
  - [Deploying to Azure Static Web Apps](#deploying-to-azure-static-web-apps)
- [Verifying end-to-end](#verifying-end-to-end)
- [Troubleshooting](#troubleshooting)
- [Cost notes](#cost-notes)

---

## Architecture

![Architecture diagram](./architecture_diagram.drawio)

```
                        ┌────────────────┐
                        │  User Browser  │
                        └───────┬────────┘
                                │  HTTPS · React SPA + /api/*
                                ▼
   ┌─────────────────────────────────────────────────────────────┐
   │                        Azure (East US 2)                    │
   │                                                             │
   │  ┌────────────────────┐         ┌────────────────────────┐  │
   │  │  Static Web App    │ HTTPS ▶ │  Cosmos DB (SQL API)   │  │
   │  │  React + Managed   │ Cosmos  │  WeatherStation /      │  │
   │  │  Functions (Node)  │  key    │  bme688_telemetry      │  │
   │  └────────────────────┘         └─────────▲──────────────┘  │
   │                                           │ Routing         │
   │                                           │ (custom         │
   │                                           │ endpoint, PK    │
   │                                           │ {deviceid}-     │
   │                                           │  {YYYY}-{MM})   │
   │  ┌────────────┐  registry      ┌──────────┴────────────┐    │
   │  │   DPS      │◀─ ─ ─ ─ ─ ─ ─ ▶│  IoT Hub               │   │
   │  │ (provision)│                 │  temp-sensor-iot       │  │
   │  └────▲───┬───┘                 └────────────▲───────────┘  │
   │       │   │ assigned hub                     │              │
   │       │   ▼                                  │ MQTT/TLS     │
   └───────┼──────────────────────────────────────┼──────────────┘
           │ MQTT/TLS                             │ JSON telemetry
           │ register                             │
   ┌───────┴──────────────────────────────────────┴──────────────┐
   │                        Edge / Device                        │
   │   ┌──────────────┐    I²C   ┌──────────────┐                │
   │   │   BME688     │ ◀──────▶ │    ESP32     │                │
   │   │  (sensor)    │          │  Azure SDK   │                │
   │   └──────────────┘          │  for C       │                │
   │                             └──────────────┘                │
   └─────────────────────────────────────────────────────────────┘

   Legend:  ──▶ data plane     ─ ─▶ control plane
```

### Flow at a glance

1. **Boot** — ESP32 connects to Wi-Fi, calls **DPS** with its registration ID + SAS key.
2. **Provisioning** — DPS creates a device identity in **IoT Hub** and returns the hub hostname to the device.
3. **Telemetry** — ESP32 publishes BME688 readings as JSON over **MQTT/TLS** to IoT Hub every few seconds.
4. **Routing** — IoT Hub's custom endpoint routes every message to a **Cosmos DB** container, synthesizing a monthly partition key.
5. **API** — Azure Functions (inside the SWA) query Cosmos and expose `/api/latest` and `/api/history`.
6. **Dashboard** — React SPA polls those endpoints every 10s and renders live cards + time-series charts.

---

## Repository layout

```
Temp-sensor/
├── README.md                      # this file
├── architecture_diagram.drawio    # editable diagram (draw.io / VS Code extension)
│
├── Temp-sensor-iot-device/        # ESP32 Arduino sketch
│   ├── Temp-sensor-iot-device.ino
│   ├── AzureIoT.cpp / .h          # MQTT + DPS + IoT Hub plumbing
│   ├── Azure_IoT_PnP_Template.cpp # telemetry payload generator
│   ├── iot_configs.h              # Wi-Fi SSID, DPS scope, device ID, SAS key
│   └── readme.md
│
└── dashboard/                     # Web dashboard
    ├── api/                       # Azure Functions (Node 20, TypeScript, v4 model)
    │   ├── src/
    │   │   ├── cosmos.ts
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
    │   ├── App.tsx / .css
    │   ├── main.tsx
    │   └── types.ts
    ├── index.html
    ├── package.json
    ├── vite.config.ts
    ├── tsconfig.json
    └── staticwebapp.config.json
```

---

## Prerequisites

| Tool | Purpose | Install |
|---|---|---|
| Azure subscription | All cloud resources | <https://azure.microsoft.com/free> |
| Azure CLI | Provision Azure resources | `winget install Microsoft.AzureCLI` |
| Node.js 20 LTS | React + Functions runtime | `winget install OpenJS.NodeJS.LTS` |
| Azure Functions Core Tools v4 | Run Functions locally | `npm i -g azure-functions-core-tools@4 --unsafe-perm true` |
| Static Web Apps CLI | Local dev + direct deploy | `npm i -g @azure/static-web-apps-cli` |
| Arduino IDE 2.x or PlatformIO | Build/flash ESP32 firmware | <https://www.arduino.cc/en/software> |
| draw.io / VS Code Draw.io extension | View/edit `architecture_diagram.drawio` | VS Code marketplace |

Log in once:

```powershell
az login
az account set --subscription "<your subscription name or id>"
```

Variables used throughout this README (PowerShell):

```powershell
$RG       = "iot-project-rg"
$LOCATION = "eastus2"
$COSMOS   = "temp-sensor-cosmos-db"
$DB       = "WeatherStation"
$CONTAINER= "bme688_telemetry"
$HUB      = "temp-sensor-iot"
$DPS      = "temp-sensor-dps"
$SWA      = "temp-sensor-dashboard"
$DEVICE   = "temp-sensor-device-1"
```

---

## Azure setup

All commands assume PowerShell. The variables above must be set first (or substitute literally).

### 1. Resource group

```powershell
az group create --name $RG --location $LOCATION
```

### 2. Cosmos DB account, database, container

```powershell
# Account (free tier eligible — one per subscription)
az cosmosdb create `
  --name $COSMOS `
  --resource-group $RG `
  --locations regionName=$LOCATION `
  --enable-free-tier true `
  --default-consistency-level Session

# Database
az cosmosdb sql database create `
  --account-name $COSMOS `
  --resource-group $RG `
  --name $DB

# Container — partition key MUST be /device_id to match the IoT Hub routing config
az cosmosdb sql container create `
  --account-name $COSMOS `
  --resource-group $RG `
  --database-name $DB `
  --name $CONTAINER `
  --partition-key-path "/device_id" `
  --throughput 400
```

Grab the primary key for later:

```powershell
$COSMOS_KEY = az cosmosdb keys list `
  --name $COSMOS `
  --resource-group $RG `
  --query primaryMasterKey -o tsv
```

### 3. IoT Hub

```powershell
# Free tier (F1) — one per subscription; 8,000 msg/day
az iot hub create `
  --name $HUB `
  --resource-group $RG `
  --location $LOCATION `
  --sku F1 `
  --partition-count 2
```

### 4. Device Provisioning Service (DPS)

```powershell
# Create DPS instance
az iot dps create `
  --name $DPS `
  --resource-group $RG `
  --location $LOCATION

# Link DPS to your IoT Hub
$HUB_CONN = az iot hub connection-string show `
  --hub-name $HUB --policy-name iothubowner --query connectionString -o tsv

az iot dps linked-hub create `
  --dps-name $DPS `
  --resource-group $RG `
  --connection-string $HUB_CONN `
  --location $LOCATION

# Create an individual enrollment (SAS symmetric-key auth — simplest for one device)
az iot dps enrollment create `
  --dps-name $DPS `
  --resource-group $RG `
  --enrollment-id $DEVICE `
  --attestation-type symmetricKey `
  --device-id $DEVICE
```

Capture the values your firmware will need:

```powershell
# DPS ID Scope
az iot dps show --name $DPS --resource-group $RG --query properties.idScope -o tsv

# DPS global endpoint (always this; keep for reference)
"global.azure-devices-provisioning.net"

# Device SAS primary key (paste into iot_configs.h)
az iot dps enrollment show `
  --dps-name $DPS `
  --resource-group $RG `
  --enrollment-id $DEVICE `
  --show-keys `
  --query attestation.symmetricKey.primaryKey -o tsv
```

### 5. IoT Hub → Cosmos DB routing

Add a Cosmos DB custom endpoint, then a route that sends all telemetry to it.

```powershell
# Cosmos endpoint with synthetic PK template
az iot hub message-endpoint create cosmosdb-container `
  --hub-name $HUB `
  --endpoint-name cosmos-db-routing `
  --container $CONTAINER `
  --database $DB `
  --cosmosdb-account-name $COSMOS `
  --primary-key $COSMOS_KEY `
  --partition-key-name device_id `
  --partition-key-template "{deviceid}-{YYYY}-{MM}"

# Route — every telemetry message goes to Cosmos
az iot hub message-route create `
  --hub-name $HUB `
  --route-name cosmos-db-route `
  --source devicemessages `
  --endpoint-name cosmos-db-routing `
  --enabled true `
  --condition "true"
```

> **F1 (free) IoT Hub allows only one custom endpoint.** Adding this route also stops messages from reaching the built-in `events` endpoint — IoT Hub Explorer will no longer show telemetry. That's expected on the free tier.

---

## Device firmware

The Arduino sketch lives in [`Temp-sensor-iot-device/`](./Temp-sensor-iot-device/). See its own [readme.md](./Temp-sensor-iot-device/readme.md) for board setup and library installation.

Edit [`iot_configs.h`](./Temp-sensor-iot-device/iot_configs.h) with the values you captured above:

```c
#define IOT_CONFIG_WIFI_SSID            "<your Wi-Fi SSID>"
#define IOT_CONFIG_WIFI_PASSWORD        "<your Wi-Fi password>"
#define IOT_CONFIG_DPS_ID_SCOPE         "<DPS ID Scope, e.g. 0ne01234ABC>"
#define IOT_CONFIG_DEVICE_ID            "temp-sensor-device-1"
#define IOT_CONFIG_DEVICE_SYMMETRIC_KEY "<SAS primary key from DPS enrollment>"
```

Then in Arduino IDE: select board **ESP32 Dev Module** → Upload.

The firmware publishes JSON every 5 seconds (configurable) and sets `content-type: application/json` + `content-encoding: utf-8` so IoT Hub stores the body as a real JSON object in Cosmos (not base64).

---

## Dashboard (web app + API)

Source in [`dashboard/`](./dashboard/). See [`dashboard/README.md`](./dashboard/README.md) for the deep dive; quick reference below.

### Local development

**Terminal 1 — API**
```powershell
cd dashboard\api
Copy-Item local.settings.json.template local.settings.json
# Edit local.settings.json: paste $COSMOS_KEY into COSMOS_KEY
npm install
npm run build
npm start           # http://localhost:7071/api/latest
```

**Terminal 2 — React app**
```powershell
cd dashboard
npm install
npm run dev         # http://localhost:5173
```

Vite proxies `/api/*` to `localhost:7071` so the SPA and Functions feel like one app.

### Deploying to Azure Static Web Apps

```powershell
# 1. Create the Static Web App (free tier)
az staticwebapp create `
  --name $SWA `
  --resource-group $RG `
  --location $LOCATION `
  --sku Free

# 2. Set Cosmos connection settings (these become process.env.* in the API)
az staticwebapp appsettings set `
  --name $SWA `
  --resource-group $RG `
  --setting-names `
    COSMOS_ENDPOINT="https://$COSMOS.documents.azure.com:443/" `
    COSMOS_KEY="$COSMOS_KEY" `
    COSMOS_DATABASE="$DB" `
    COSMOS_CONTAINER="$CONTAINER"

# 3. Get deployment token
$TOKEN = az staticwebapp secrets list `
  --name $SWA `
  --resource-group $RG `
  --query "properties.apiKey" -o tsv

$env:SWA_CLI_DEPLOYMENT_TOKEN = $TOKEN

# 4. Build
cd dashboard
npm install ; npm run build
cd api ; npm install ; npm run build ; cd ..

# 5. Deploy (note: --api-version 20 is required; default is 16 and rejected)
swa deploy `
  --app-location . `
  --output-location dist `
  --api-location api `
  --api-language node `
  --api-version 20 `
  --env production
```

The CLI prints the live URL when done (e.g. `https://temp-sensor-dashboard.azurestaticapps.net`).

> Subsequent deploys = re-run steps 4–5 only.

---

## Verifying end-to-end

1. **Device → IoT Hub**
   Portal → IoT Hub → **Metrics** → add `Telemetry messages sent`. Should be > 0 within seconds of boot.

2. **IoT Hub → Cosmos**
   Portal → IoT Hub → **Metrics** → add `Routing Delivery`, split by **EndpointName** + **Result**. `cosmos-db-routing` should have `Success` > 0.

3. **Cosmos has data**
   Cosmos Data Explorer → run:
   ```sql
   SELECT TOP 5 c.Body.temperature, c.Body.humidity, c._ts
   FROM c
   ORDER BY c._ts DESC
   ```

4. **API responds**
   ```
   https://<your-swa>.azurestaticapps.net/api/latest
   ```
   Should return the latest reading as JSON.

5. **Dashboard renders**
   Open the SWA URL — cards populate within 10s; charts fill in based on data already in Cosmos.

---

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Messages reach IoT Hub but Cosmos is empty | Check `Routing Delivery` metric. If failures: Cosmos firewall or stale key. If 0 deliveries: route disabled. |
| Cosmos `Body` is base64 string, not JSON | Device didn't set `$.ct=application/json` + `$.ce=utf-8` in the publish topic. Fixed in firmware — see `azure_iot_send_telemetry()`. |
| Dashboard cards show `--` | API error. Check browser console + Functions logs in SWA → **Functions**. |
| 500 with `COSMOS_ENDPOINT and COSMOS_KEY must be set` | Missing/typo'd env vars in SWA → **Environment variables**. |
| `swa deploy` fails with `Cannot deploy to the function app because Function language info isn't provided` | Pass `--api-language node --api-version 20`. |
| IoT Hub Explorer no longer shows messages | Expected after adding routing on F1 (single endpoint allowed). |
| Device fails provisioning with 401 | Wrong SAS key in `iot_configs.h`, or enrollment doesn't match registration ID. |

---

## Cost notes

| Resource | Tier | Cost |
|---|---|---|
| Resource group | — | Free |
| IoT Hub | **F1** (free) | 8,000 msg/day, 1 custom endpoint |
| DPS | Standard | First 1,000 device registrations / month free |
| Cosmos DB | **Free tier** | 1,000 RU/s + 25 GB free per account |
| Static Web App | **Free** | 100 GB egress / month, managed Functions included |
| **Total** | | **$0/month** for this scale |

Everything in this project runs entirely on free tiers as long as you stay within the included quotas.

---

## Attribution

The device firmware uses these open-source components — install them via Arduino Library Manager, do **not** vendor their source into this repo:

| Component | License | Source |
|---|---|---|
| Azure SDK for C | MIT, © Microsoft | <https://github.com/Azure/azure-sdk-for-c> |
| Azure SDK for C Arduino | MIT, © Microsoft | <https://github.com/Azure/azure-sdk-for-c-arduino> |
| Bosch BSEC / BME68x library | BSD-3-Clause, © Bosch Sensortec | <https://github.com/boschsensortec/Bosch-BSEC2-Library> |
| PubSubClient (MQTT) | MIT, © Nick O'Leary | <https://github.com/knolleary/pubsubclient> |

The files [`AzureIoT.cpp`/`.h`](./Temp-sensor-iot-device/AzureIoT.cpp) and [`Azure_IoT_PnP_Template.cpp`/`.h`](./Temp-sensor-iot-device/Azure_IoT_PnP_Template.cpp) are adapted from the [Espressif ESP32 Azure IoT Kit sample](https://github.com/Azure/azure-sdk-for-c-arduino/tree/main/examples/Azure_IoT_PnP_Template) and retain the original Microsoft copyright headers.

---

## License

Original code in this repository is licensed under the [MIT License](./LICENSE).
Third-party components retain their original licenses (see Attribution above).
