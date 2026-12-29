import { expect, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test';

export const unique = (prefix: string): string => `${prefix}${Math.random().toString(36).slice(2, 8)}`;

export interface Seat {
  page: Page;
  context: BrowserContext;
  name: string;
}

/** Un navegador aparte que respeta el tamaño del proyecto; con `login` ya tiene sesión de prueba. */
export async function newSeat(browser: Browser, info: TestInfo, prefix: string, login = true): Promise<Seat> {
  const { baseURL, viewport, isMobile, hasTouch } = info.project.use;
  const context = await browser.newContext({ baseURL, viewport, isMobile, hasTouch });
  const page = await context.newPage();
  const name = unique(prefix);
  if (login) {
    const response = await page.request.post('/api/auth/test-login', { data: { name } });
    expect(response.ok()).toBe(true);
  }
  return { page, context, name };
}
