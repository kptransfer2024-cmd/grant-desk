import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { expect, test as base, type Page } from '@playwright/test';

/** Every test also fails on console errors, page errors or any request beyond the app's own files. */
const test = base.extend<{ guard: void }>({
  guard: [async ({ page, baseURL }, use) => {
    const problems: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text()); });
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('request', (r) => { if (!r.url().startsWith(baseURL!) && !/^(blob|data):/.test(r.url())) problems.push(`request to ${r.url()}`); });
    await use();
    expect(problems).toEqual([]);
  }, { auto: true }],
});

const tab = (page: Page, name: string) => page.getByRole('tab', { name }).click();
const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

async function exportJson(page: Page): Promise<string> {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export JSON' }).click()]);
  return readFile(await d.path(), 'utf8');
}
const importJson = (page: Page, text: string) =>
  page.getByLabel('Import file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) });

test('inbox lists, searches and filters tracks', async ({ page }) => {
  await page.goto('');
  await expect(page.getByText('Rule-based demo · no live calls or submission')).toBeVisible();
  const rows = page.locator('table.grid tbody tr');
  await expect(rows).toHaveCount(7);
  await page.getByRole('searchbox').fill('recoding');
  await expect(rows).toHaveCount(1);
  await rows.getByRole('link').click();
  await expect(page.getByRole('heading', { name: 'Recoding America Fund' })).toBeVisible();
  await page.getByRole('link', { name: 'All tracks' }).click();
  await expect(page.getByRole('searchbox')).toHaveValue('recoding');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByLabel('Route').selectOption('closed_round');
  await expect(rows).toHaveCount(2);
  await page.getByRole('link', { name: 'Knowledge' }).click();
  await page.getByRole('link', { name: 'Opportunities' }).click();
  await expect(rows).toHaveCount(2);
  await page.getByRole('searchbox').fill('zzz');
  await expect(page.getByText('No tracks match these filters')).toBeVisible();
});

test('O06 walkthrough: consult, draft, review, track, reload, export, reset, import', async ({ page }) => {
  await page.goto('#/opportunities?sel=O06&tab=consult');
  await page.getByRole('button', { name: 'Mark consultation as requested' }).click();
  await page.getByLabel('Question 1').fill('Which step could another agency reuse?');
  await page.getByLabel('Answer 1').fill('The follow-up email step');
  await page.getByRole('button', { name: 'Pursue' }).click();
  await expect(page.getByText('Workflow: Consultation complete')).toBeVisible();

  await tab(page, 'Draft and review');
  await page.getByRole('button', { name: 'Create draft from template' }).click();
  const draft = page.getByLabel('Draft text');
  await expect(draft).toHaveValue(/42% of the 50 non-bouncing emails/);
  await expect(draft).toHaveValue(/The follow-up email step/);
  await draft.fill('My edited draft');
  await page.getByRole('button', { name: 'Create again from template' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(draft).toHaveValue('My edited draft');
  await expect(page.getByRole('button', { name: 'Approve internal preparation' })).toBeDisabled();
  await page.getByLabel('Every factual statement').check();
  await page.getByLabel('Review comments').fill('Partner still to confirm');
  await page.getByRole('button', { name: 'Approve internal preparation' }).click();
  await expect(page.getByText('6 checks were open')).toBeVisible();

  await tab(page, 'Tracking');
  await expect(page.getByRole('button', { name: 'Ready for manual submission' })).toBeDisabled();
  await page.getByLabel('Owner').fill('RA');
  await page.getByLabel('Follow-up date').fill('2026-12-28');
  await expect(page.getByText('overdue by 2 days').first()).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Owner')).toHaveValue('RA');
  await tab(page, 'Draft and review');
  await expect(draft).toHaveValue('My edited draft');

  await page.getByRole('link', { name: 'Tracker' }).click();
  const saved = await exportJson(page);
  await page.getByRole('button', { name: 'Reset sample' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('overdue by 2 days')).toBeVisible();
  await page.getByRole('button', { name: 'Reset sample' }).click();
  await page.getByRole('button', { name: 'Delete my changes' }).click();
  await expect(page.getByText('overdue by 2 days')).toHaveCount(0);

  await importJson(page, saved.replace('"schema_version": 1', '"schema_version": 9'));
  await expect(page.getByText('Import rejected. Nothing was changed.')).toBeVisible();
  await importJson(page, saved);
  await page.getByRole('button', { name: 'Replace with import' }).click();
  await expect(page.getByText('overdue by 2 days')).toBeVisible();
  expect(JSON.parse(await exportJson(page)).decision_state).toEqual(JSON.parse(saved).decision_state);
});

test('manual lead: errors, inert text, edit clears checks, delete', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: 'Enter a lead' }).click();
  await page.getByLabel('Sponsor or program').fill('<img src=x onerror=alert(1)>');
  await page.getByLabel('Track or round').fill('Spring 2027');
  await page.getByLabel('Sponsor link').fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Save lead' }).click();
  await expect(page.getByText('Nothing was saved')).toBeVisible();
  await page.getByLabel('Sponsor link').fill('https://example.org/call');
  await page.getByRole('button', { name: 'Save lead' }).click();
  await expect(page.getByRole('heading', { name: '<img src=x onerror=alert(1)>' })).toBeVisible();
  await expect(page.locator('.verdict').getByText('Verify first')).toBeVisible();
  await expect(page.getByText('No deadline established by a source.')).toBeVisible();

  await page.getByText('Record an applicant or round check').click();
  await page.getByLabel('Eligibility', { exact: true }).selectOption('confirmed_eligible');
  await page.getByRole('button', { name: 'Save check' }).click();
  await expect(page.getByText('Name the exact applicant before confirming')).toBeVisible();
  await page.getByLabel('Exact applicant').fill('Example Nonprofit');
  await page.getByLabel('Eligibility reason').fill('Listed in the notice');
  await page.getByLabel('Eligibility source').selectOption({ index: 1 });
  await page.getByLabel('Eligibility checked on').fill('2026-12-29');
  await page.getByRole('button', { name: 'Save check' }).click();
  await expect(page.locator('.facts').getByText('Confirmed eligible')).toBeVisible();

  await page.getByRole('button', { name: 'Edit lead' }).click();
  await page.getByLabel('Deadline', { exact: true }).selectOption('date_only');
  await page.getByLabel('Deadline date').fill('2026-12-01');
  await page.getByRole('button', { name: 'Save lead' }).click();
  await expect(page.locator('.facts').getByText('Unverified')).toBeVisible();
  await expect(page.locator('.detail').getByText('Closed round').first()).toBeVisible();

  await page.getByRole('button', { name: 'Delete lead' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete lead' }).click();
  await expect(page.locator('table.grid tbody tr')).toHaveCount(7);
});

test('closed rounds only get a monitoring memo', async ({ page }) => {
  await page.goto('#/opportunities?sel=O05&tab=draft');
  await expect(page.getByText('Monitoring memo')).toBeVisible();
  await page.getByRole('button', { name: 'Create draft from template' }).click();
  await expect(page.getByLabel('Draft text')).toHaveValue(/No application is drafted for this track/);
  await expect(page.getByRole('button', { name: 'Approve internal preparation' })).toBeDisabled();
});

test('evidence can be added, removed and reset', async ({ page }) => {
  await page.goto('#/opportunities?sel=O06');
  const cards = page.locator('.cards').first().getByRole('article');
  await expect(cards).toHaveCount(6);
  await page.getByRole('button', { name: 'Remove K33' }).click();
  await expect(cards).toHaveCount(5);
  await page.getByText('Other evidence from these projects').click();
  await page.getByRole('button', { name: 'Add K13c' }).click();
  await expect(cards).toHaveCount(6);
  await page.getByRole('button', { name: 'Reset to the original selection' }).click();
  await expect(page.getByRole('button', { name: 'Remove K33' })).toBeVisible();
});

test('using a later date closes the fellowship and asks for re-verification', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-03-01T12:00:00-08:00'));
  await page.goto('#/opportunities?sel=O01');
  await expect(page.locator('.verdict').getByText('Verify first')).toBeVisible();
  await page.getByLabel('Judge dates as of').selectOption('current');
  await expect(page.locator('.verdict').getByText('○ Monitor')).toBeVisible();
  await expect(page.getByText(/Re-verify it before acting/)).toBeVisible();
});

test('knowledge and sources: search, links and local requests', async ({ page }) => {
  await page.goto('#/knowledge?q=notification');
  await expect(page.getByRole('article', { name: /K13b/ })).toContainText('Denominator is 50, not 63');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByText('19 of 19 claims')).toBeVisible();
  await expect(page.getByText('4 of 4 messages')).toBeVisible();
  for (const a of await page.locator('a[href^="http"]').all()) {
    expect(await a.getAttribute('rel')).toContain('noreferrer');
    expect(await a.getAttribute('target')).toBe('_blank');
  }
  await page.goto('#/sources');
  await expect(page.getByText('Planned, not connected')).toHaveCount(5);
  await page.getByLabel('Source name').fill('Example');
  await page.getByLabel('Source link').fill('https://paperprisons.org');
  await page.getByRole('button', { name: 'Add request' }).click();
  await expect(page.getByText('Already listed as')).toBeVisible();
  await page.getByLabel('Source link').fill('https://example.org/feed');
  await page.getByRole('button', { name: 'Add request' }).click();
  await expect(page.getByRole('button', { name: 'Delete request Example' })).toBeVisible();
});

test('works without storage, and export still saves the work', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }));
  await page.goto('#/opportunities?sel=O06&tab=tracking');
  await expect(page.getByRole('alert')).toContainText('blocking storage');
  await page.getByLabel('Owner').fill('RA');
  await page.getByRole('link', { name: 'Tracker' }).click();
  expect(JSON.parse(await exportJson(page)).decision_state.O06.owner).toBe('RA');
});

test('keyboard: skip link, tabs and dialog focus', async ({ page }) => {
  await page.goto('#/opportunities?sel=O06');
  await page.getByRole('tab', { name: 'Brief' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: '5-min consultation' })).toBeFocused();
  await expect(page.getByLabel('Question 1')).toBeVisible();
  const opener = page.getByRole('button', { name: 'Enter a lead' });
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
});

for (const path of ['opportunities', 'opportunities?sel=O06', 'opportunities?sel=O06&tab=consult', 'opportunities?sel=O06&tab=draft',
  'opportunities?sel=O06&tab=tracking', 'knowledge?project=DJ', 'sources', 'tracker', 'how-it-works']) {
  test(`accessible, with nothing cut off: ${path}`, async ({ page }) => {
    await page.goto(`#/${path}`);
    await expect(page.locator('h1')).toBeVisible();
    await noSideScroll(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
  });
}
