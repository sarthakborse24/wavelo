import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

for (const theme of ['dark', 'light']) {
  test('checks WCAG A and AA rules in ' + theme + ' theme', async ({ page }) => {
    await page.route('**/api/catalog?**', (route) =>
      route.fulfill({ status: 503, json: { error: 'unavailable' } }),
    )
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Find your frequency.' })).toBeVisible()
    if (theme === 'light') await page.getByRole('button', { name: 'Switch to light theme' }).click()
    const report = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(
      report.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) })),
    ).toEqual([])
  })
}
