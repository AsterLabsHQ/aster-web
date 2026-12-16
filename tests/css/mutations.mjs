import assert from 'node:assert/strict'

export async function verifyStyles(page, computed, styles, verifyLinked) {
  const entry = 'iframe.html'
  await verifyLinked('.sb-preview{opacity:.7}.opacity-60{opacity:.6}')
  await assert.rejects(verifyLinked('.opacity-70{opacity:.7}'), {
    message: 'CSS-UNCOVERED iframe.html opacity-70',
  })
  const verify = (css, names) => computed(page, entry, css, names)
  await assert.rejects(
    verify([...styles, '.missing{display:none}'], ['missing']),
    { message: 'CSS-UNCOVERED iframe.html missing' },
  )
  for (const [token, value] of [
    ['gap-2', 'var(--missing)'],
    ['gap-2', '8'],
    ['gap-4', '2px'],
    ['gap-6', 'normal'],
    ['gap-8', '10px'],
  ]) {
    const broken = styles.map((s) =>
      s.replace(
        new RegExp('\\.' + token + '\\{[^}]*\\}'),
        '.' + token + '{gap:' + value + '}',
      ),
    )
    await assert.rejects(verify(broken, [token]), {
      message: 'CSS-COMPUTED iframe.html ' + token + ' light comfortable',
    })
  }

  const extra =
    '.py-2{padding-block:.5rem}.mt-4{margin-top:1rem}.justify-between{justify-content:space-between}.min-w-0{min-width:0}'
  await verify(
    [...styles, extra],
    ['py-2', 'mt-4', 'justify-between', 'min-w-0'],
  )
  for (const [token, rule, scope = 'light comfortable'] of [
    ['flex', '.flex{display:block}'],
    ['flex-col', '.flex-col{flex-direction:row}'],
    ['py-2', '.py-2{padding-block:1px}'],
    ['mt-4', '.mt-4{margin-top:0}'],
    [
      'data-disabled:opacity-60',
      String.raw`.data-disabled\:opacity-60[data-disabled]{opacity:1}`,
      'light comfortable data-disabled',
    ],
    [
      'hover:bg-brand/10',
      String.raw`.hover\:bg-brand\/10:hover{background:transparent!important}`,
      'light comfortable hover',
    ],
    [
      '--canvas',
      '[data-theme=dark]{--canvas:#123!important}',
      'dark comfortable',
    ],
    ['bg-brand', '.bg-brand{background:red!important}'],
    ['bg-brand', '[data-density=comfortable] .bg-brand{background:red}'],
    [
      'h-(--row-h)',
      String.raw`[data-density=compact] .h-\(--row-h\){height:auto!important}`,
      'light compact',
    ],
    ['gap-2', '[data-density=compact] .gap-2{gap:1px}', 'light compact'],
    [
      'gap-6',
      '[data-theme=dark][data-density=comfortable] .gap-6{gap:0}',
      'dark comfortable',
    ],
    ...['top', 'right', 'bottom', 'left'].map((side) => [
      'border-outline',
      '.border-outline{border-' + side + '-color:red}',
    ]),
  ]) {
    const names = token.startsWith('--') ? [] : [token]
    const id = token.startsWith('hover:') ? 'CSS-HOVER' : 'CSS-COMPUTED'
    await assert.rejects(verify([...styles, extra, rule], names), {
      message: `${id} ${entry} ${token} ${scope}`,
    })
  }
}

export async function previewLink(page, body) {
  const url = 'https://example.test/iframe.html'
  await page.route(url, (route) =>
    route.fulfill({
      body,
      contentType: 'text/html',
      headers: { 'Content-Security-Policy': "default-src 'none'" },
    }),
  )
  await page.setContent(`<iframe src="${url}"></iframe>`)
  const frame = page.frame({ url })
  await frame.evaluate(() => {
    const link = document.body.appendChild(document.createElement('a'))
    link.href = '#sample'
    link.click()
  })
  assert.equal(frame.url(), url + '#sample')
}
