import { createApp } from './app.js';
import { migrate } from './migrate.js';

const port = Number(process.env.API_PORT ?? 3001);
await migrate();
createApp({ rateLimits: false }).listen(port, () => {
  console.log(`[api] listening on http://localhost:${port}`);
});
