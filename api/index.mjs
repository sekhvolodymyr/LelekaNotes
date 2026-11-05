import { createApplication } from '../server/index.mjs';
import { openCloudStore } from '../server/cloud-storage.mjs';

let application;
async function initialize() {
  if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN || !process.env.APP_URL) {
    throw new Error('Missing production database or APP_URL configuration');
  }
  const storage = await openCloudStore({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  return createApplication({ storage, config: { trustVercelProxy: true } });
}

export default async function handler(req, res) {
  try {
    application ||= initialize().catch(error => { application = null; throw error; });
    return await (await application).handler(req, res);
  } catch {
    res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ error: 'Сервер тимчасово недоступний. Спробуй пізніше.' }));
  }
}
