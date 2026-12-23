// Run against an already authenticated, isolated test page. No credentials or device routing.
import assert from 'node:assert/strict'

export async function verifyKeyboard(page) {
  const button = page.locator('button[type=submit]').first()
  await button.evaluate(el => el.scrollIntoView({block:'center'}))
  await page.waitForFunction(() => {
    const box = document.querySelector('button[type=submit]').getBoundingClientRect()
    return box.y >= 0 && box.bottom <= visualViewport.height
  }, undefined, {timeout:5000})
  const box = await button.boundingBox()
  assert.ok(box.height>=44)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.activeElement?.tagName==='INPUT'))
  return box
}

export async function verifySafetyLock(page) {
  const nav=page.locator('nav[aria-label="Site manager sections"] button')
  await nav.nth(2).click()
  await page.getByRole('button',{name:/confirm and unlock/i}).waitFor()
  assert.equal(await page.locator('app-attendance-row').count(),0)
}

export async function verifyRoster(page, marker) {
  assert.ok(/^QA[0-9]+-$/.test(marker))
  const rows=page.locator('app-attendance-row article')
  await rows.first().waitFor()
  assert.equal(await rows.count(),5)
  assert.equal(await rows.filter({hasText:marker}).count(),5)
}

export async function verifyExit(page) {
  const origin=new URL(page.url()).origin
  const denied=url=>url.origin===origin && /^\/(login|landing)(\/|$)/.test(url.pathname)
  await page.getByRole('button',{name:/^sign out$/i}).click()
  await page.waitForURL(denied)
  await page.goBack()
  await page.waitForURL(denied)
  assert.equal(await page.locator('app-attendance-row').count(),0)
  await page.goto(origin+'/site-manager')
  await page.waitForURL(url=>url.origin===origin && url.pathname.startsWith('/login'))
}

export async function verifyOffice(page,site,day) {
  assert.ok(site.startsWith('UAT QA ') && /^\d{4}-\d{2}-\d{2}$/.test(day))
  await page.locator('app-ui-tab-nav').getByText(/recovery/i).first().click()
  const row=page.locator('.delivery-table tbody tr:visible,.delivery-cards article:visible').filter({hasText:site}).filter({hasText:day})
  await row.first().waitFor()
  assert.equal(await row.count(),1)
  assert.match(await row.innerText(),/accepted/i)
}