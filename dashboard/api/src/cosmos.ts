import { CosmosClient, Container } from '@azure/cosmos';

const endpoint = process.env.COSMOS_ENDPOINT;
const key = process.env.COSMOS_KEY;
const databaseId = process.env.COSMOS_DATABASE || 'WeatherStation';
const containerId = process.env.COSMOS_CONTAINER || 'bme688_telemetry';

if (!endpoint || !key) {
  throw new Error('COSMOS_ENDPOINT and COSMOS_KEY must be set');
}

const client = new CosmosClient({ endpoint, key });

export const container: Container = client.database(databaseId).container(containerId);
