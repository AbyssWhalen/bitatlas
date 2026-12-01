import type { FullConfig } from '@playwright/test';
import { createFixtureDirectory, seedServer } from './server-fixture';

export default async function setup(config: FullConfig) {
  // The integrated UI config supplies its own server on a different port.
  if (!config.projects.some(({ use }) => use.baseURL === 'http://127.0.0.1:4323')) return;

  // Playwright force-kills webServer children on Windows. The runner owns this server and its teardown.
  const directory = await createFixtureDirectory('server-implementation-2026-11-20', 'browser-server');
  try {
    const { app } = await seedServer(directory.folder, 4323, true);
    return async () => {
      await app.close();
      await directory.remove();
    };
  } catch (error) {
    await directory.remove();
    throw error;
  }
}
