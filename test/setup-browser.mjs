import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { rmdirSync, existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { parse } from 'yaml'

async function verifySetup(custom) {
  const cwd = mkdtempSync(join(tmpdir(), 'foundry-onboarding-'))
  const git = (...args) => execFileSync('git', args, { cwd })
  git('init', '-q', '-b', 'main')
  writeFileSync(join(cwd, 'AGENTS.md'), 'Test project')
  git('add', 'AGENTS.md')
  git('-c', 'user.name=Demo', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Initial commit')
  const child = spawn(
    process.execPath,
    ['--import', resolve('test/release-fixture.mjs'), resolve('bin/foundry.js'), '--no-open'],
    {
      cwd,
      stdio: ['ignore', 'ignore', 'inherit'],
      env: {
        ...process.env,
        FOUNDRY_UPDATE_CHECK: '1',
        FOUNDRY_CLAUDE: resolve('test/fake-claude'),
        FOUNDRY_CODEX: resolve('test/fake-codex'),
      },
    },
  )
  const instance = join(cwd, '.tinydept/.local/instance.json')
  let browser
  try {
    for (let i = 0; i < 180 && !existsSync(instance) && child.exitCode === null; i++) await delay(100)
    const url = 'http://127.0.0.1:' + JSON.parse(readFileSync(instance)).port
    browser = await chromium.launch({
      channel: existsSync(chromium.executablePath()) ? undefined : 'chrome',
    })
    const errors = []
    for (const compact of custom ? [false] : [true, false]) {
      const page = await browser.newPage({
        viewport: compact ? { width: 375, height: 812 } : { width: 1366, height: 800 },
        reducedMotion: compact ? 'reduce' : 'no-preference',
      })
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
      page.on('pageerror', (e) => errors.push(e.message))
      page.setDefaultTimeout(7000)
      await page.goto(url)
      const button = (name) => page.getByRole('button', { name, exact: true })
      const next = () => button('Continue').click()
      const check = async (title) => {
        await page.getByRole('heading', { name: title }).waitFor()
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        assert.equal(await page.locator('nav [aria-current=step]').count(), 1)
        assert.ok(await page.locator('.terminalArt').isVisible())
        if (compact)
          assert.equal(
            await page.locator('.onboard').evaluate((el) => el.getAnimations({ subtree: true }).length),
            0,
          )
      }
      await check('Open your department')
      assert.equal(await page.locator('.caseLogo img').getAttribute('src'), '/mark.svg')
      const name = page.getByLabel('Factory name')
      assert.equal(await page.locator('.terminalTitle h1 i').count(), 0)
      assert.ok(
        await name.evaluate(
          (el) => el === document.activeElement && el.selectionStart === el.value.length,
        ),
      )
      const initialName = await name.inputValue()
      await page.keyboard.type('x')
      assert.equal(await name.inputValue(), initialName + 'x')
      assert.equal(await button('Sound').getAttribute('aria-pressed'), 'false')
      assert.equal(await button('Motion').getAttribute('aria-pressed'), String(!compact))
      if (!compact) {
        assert.ok(
          await page
            .locator('.onboard')
            .evaluate((el) =>
              el.getAnimations({ subtree: true }).some((a) => a.animationName === 'blink'),
            ),
        )
        await button('Motion').click()
        assert.equal(
          await page.locator('.onboard').evaluate((el) => el.getAnimations({ subtree: true }).length),
          0,
        )
        await button('Motion').click()
        await button('Sound').click()
        await button('Sound').click()
      }
      await name.fill('  ')
      assert.ok(await button('Continue').isDisabled())
      await name.fill('Paper Mill')
      await name.press('Enter')
      await check('Choose your agents')
      await button('Back').click()
      await check('Open your department')
      assert.equal(await name.inputValue(), 'Paper Mill')
      assert.ok(await name.evaluate((el) => el === document.activeElement))
      await page.keyboard.press('Enter')
      await check('Choose your agents')
      await page.getByLabel('Primary agent').selectOption('codex')
      if (custom) await page.getByLabel('Review agents').selectOption('claude')
      await next()
      await check('Choose a pipeline')
      const nodes = page.locator('.flowNode b')
      const gates = page.getByRole('img', { name: 'Approval required' })
      assert.deepEqual(await page.locator('.flowGroup.parallel b').allTextContents(), [
        'Verify',
        'Accessibility',
      ])
      assert.equal(await gates.count(), 2)
      await page.getByRole('button', { name: /Bug fix/ }).click()
      assert.deepEqual(await nodes.allTextContents(), ['Diagnose', 'Fix', 'Verify fix'])
      await button('Build team').click()
      assert.equal(await page.locator('.setupRoster [aria-pressed]').count(), 3)
      await button('Back').click()
      await page.getByRole('button', { name: /Build your own/ }).click()
      assert.deepEqual(await nodes.allTextContents(), ['Analyze'])
      assert.equal(await gates.count(), 0)
      assert.match(await page.locator('.setupPreview').innerText(), /read-only stage/)
      await button('Build team').click()
      await check('Build your team')
      await page.getByLabel('Agent name').fill('Tinker')
      if (custom) {
        await page.getByLabel('Stage name').fill('Discover')
        await page.getByRole('textbox', { name: /instructions/i }).fill('Find risks and propose tests.')
        await button('Add agent').click()
        assert.ok(await page.getByLabel('Stage name').evaluate((el) => document.activeElement === el))
        assert.ok(await button('Continue').isDisabled())
        await page.getByLabel('Stage name').fill('Discover')
        await page.getByLabel('Agent name').fill('Maple')
        await page.getByRole('textbox', { name: /instructions/i }).fill('Summarize risks')
        assert.ok(await button('Continue').isDisabled())
        await page.getByLabel('Stage name').fill('Plan')
        await button('Move agent earlier').click()
        await button('Move agent later').click()
        assert.equal(await page.getByLabel('Stage name').inputValue(), 'Plan')
        assert.equal(await page.getByLabel('Agent name').inputValue(), 'Maple')
        assert.equal(
          await page.getByRole('textbox', { name: /instructions/i }).inputValue(),
          'Summarize risks',
        )
        assert.equal(
          await button('Continue').isEnabled(),
          true,
          await page.locator('.setupContent').innerText(),
        )
        await next()
        await page.getByText('Require my approval after Discover').click()
        await button('Start in Blueprint').click()
        await page.getByText('What happens after Plan?').waitFor({ timeout: 15000 })
        assert.equal(new URL(page.url()).pathname, '/blueprint')
        const stages = () =>
          parse(readFileSync(join(cwd, '.tinydept/factory.yaml'), 'utf8')).config.agents
        assert.equal(stages()[0].instructions, 'Find risks and propose tests.')
        assert.equal(stages()[0].gate, true)
        assert.equal(stages()[0].write, false)
        await page.reload()
        await button('Try a read-only task').click()
        assert.match(await page.locator('dialog textarea').first().inputValue(), /Do not change files/)
        await button('Close').click()
        await button('Add agent').click()
        assert.equal(await page.getByLabel('Stage name').inputValue(), '')
        await button('Close').click()
        await button('Add implementation stage').click()
        assert.deepEqual(
          stages().map((a) => a.name),
          ['Tinker', 'Maple'],
        )
        await button('Create agent').click()
        await button('Add review stage').click()
        assert.equal(stages()[2].write, true)
        await button('Create agent').click()
        await page.getByText('Try your pipeline').waitFor()
        assert.equal(stages()[3].gate, true)
        assert.equal(stages()[3].cli, 'claude')
        await button('Blueprint library').click()
        await page.getByRole('button', { name: /Incident handoff/ }).click()
        await button('Add 2 agents to pipeline').click()
        await page.locator('dialog').waitFor({ state: 'hidden' })
        assert.deepEqual(
          stages().map((a) => a.stage),
          ['Discover', 'Plan', 'Implement', 'Review', 'Timeline', 'Handoff'],
        )
        await button('Blueprint library').click()
        await page.getByRole('button', { name: /Incident handoff/ }).click()
        assert.ok(await button('Add 2 agents to pipeline').isDisabled())
        await button('Close').click()
        await button('Skills & MCP').click()
        await button('Open Blueprint').click()
        await button('Dismiss setup guide').click()
        await page.reload()
        await button('Add agent').waitFor()
        assert.equal(await page.locator('.buildGuide').count(), 0)
        await page.close()
        continue
      }
      await next()
      await check('Open your blueprint')
      assert.ok(await button('Start in Blueprint').isVisible())
      await button('Back').click()
      assert.equal(await page.getByLabel('Agent name').inputValue(), 'Tinker')
      await button('Back').click()
      assert.equal(await page.locator('.flowNode span').innerText(), 'Tinker')
      await page.getByRole('button', { name: /Code change/ }).click()
      assert.deepEqual(await nodes.allTextContents(), ['Triage', 'Spec', 'Implement', 'Review', 'Ship'])
      await next()
      await check('Load your tools')
      await button('Back').click()
      assert.equal(
        await page.getByRole('button', { name: /Code change/ }).getAttribute('aria-pressed'),
        'true',
      )
      await next()
      await next()
      await check('Set approval gates')
      await page.getByText('Approve the spec before implementation').click()
      await button('Back').click()
      await button('Back').click()
      await check('Choose a pipeline')
      assert.equal(await gates.count(), 1)
      await next()
      await next()
      // A rejected save should return to the same form without showing a successful launch.
      let release
      const hold = new Promise((resolve) => {
        release = resolve
      })
      await page.route(
        '**/api/project/setup',
        async (route) => {
          await hold
          await route.fulfill({ status: 400, json: { error: 'Could not save the blueprint' } })
        },
        { times: 1 },
      )
      await button('Start factory').click()
      await page.locator('.bootScreen').waitFor()
      assert.equal(await page.locator('.bootRow').count(), 0)
      assert.equal(await button('Skip animation').isVisible(), !compact)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      if (compact) {
        assert.equal(
          await page.locator('.bootScreen').evaluate((el) => el.getAnimations({ subtree: true }).length),
          0,
        )
      } else {
        await button('Skip animation').click()
        assert.ok(await page.locator('.bootScreen').isVisible())
      }
      release()
      await page.getByText('Could not save the blueprint').waitFor()
      await check('Set approval gates')
      if (!compact) {
        // Simulate a successful POST followed by a failed dashboard fetch.
        const dashboard = /\/api\/[\da-f-]{36}$/
        const disconnect = (route) => route.abort()
        await page.route(dashboard, disconnect)
        await button('Start factory').click()
        await button('Retry').waitFor()
        assert.equal(await page.locator('.bootRow').count(), 0)
        await page.unroute(dashboard, disconnect)
        await button('Retry').click()
        await page.getByText('5 stages · 1 approval').waitFor()
        assert.equal(await page.locator('.bootRow').count(), 4)
        await page.getByRole('heading', { name: 'Overview', exact: true }).waitFor({ timeout: 15000 })
        assert.equal(new URL(page.url()).pathname, '/overview')
        assert.equal(await page.locator('.pipeline .machine').count(), 5)
        assert.equal(await page.locator('aside .switch, .top .avatar').count(), 0)
        assert.equal(await page.locator('.brand img').getAttribute('src'), '/mark.svg')
        const { version } = JSON.parse(readFileSync('package.json'))
        const badge = button('Tiny Dept. v' + version)
        await page.evaluate(() => document.fonts.ready)
        for (const width of [1366, 1024]) {
          await page.setViewportSize({ width, height: 800 })
          const size = await badge.evaluate((el) => ({
            fits: el.scrollWidth <= el.clientWidth && el.clientHeight < 32,
            inside: el.getBoundingClientRect().right <= el.closest('aside').getBoundingClientRect().right,
            width: el.clientWidth,
            height: el.clientHeight,
          }))
          assert.ok(size.fits && size.inside, `Version badge at ${width}px: ${JSON.stringify(size)}`)
        }
        await page.setViewportSize({ width: 1366, height: 800 })
        await badge.click()
        await page.getByText('Running v' + version, { exact: true }).waitFor()
        assert.ok(await button('Update and restart').isEnabled())
        await page.getByText('Update from the terminal').click()
        await button('Copy update command').click()
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'npx tinydept@99.10.0')
        await button('Close').click()
        await page.setViewportSize({ width: 375, height: 812 })
        await button('Update available · v99.10.0').click()
        await button('Update and restart').waitFor()
        await page.getByText('Update from the terminal').click()
        await page.getByText('Ctrl+C', { exact: true }).waitFor()
        assert.ok(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
        await button('Close').click()
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        await page.setViewportSize({ width: 1366, height: 800 })
        const reopened = execFileSync(process.execPath, [resolve('bin/foundry.js'), '--no-open'], {
          cwd,
          encoding: 'utf8',
        })
        assert.match(reopened, /older instance.*99\.10\.0/)
        console.log('Passed version display, registry update, mobile dialog, copy and repeat launch')
        await button('CLI sign-ins').click()
        assert.equal(await button('New factory').count(), 0)
        await button('Close').click()
        const saved = parse(readFileSync(join(cwd, '.tinydept/factory.yaml'), 'utf8'))
        assert.equal(saved.name, 'Paper Mill')
        assert.equal(saved.config.agents[0].cli, 'codex')
        assert.equal(saved.config.agents[0].stage, 'Triage')
        assert.deepEqual(
          saved.config.agents.filter((a) => a.gate).map((a) => a.stage),
          ['Review'],
        )
        assert.ok(saved.config.agents.some((a) => a.stage === 'Review'))
        // Exercise a real HTTP MCP call from the test CLI, then approve via the Inbox.
        await button('New run').click()
        const dialog = page.locator('dialog')
        await dialog.locator('textarea').fill('MCP review fixture')
        await dialog.getByText('Advanced options', { exact: true }).click()
        await dialog.getByText('Review for improvements only', { exact: true }).click()
        await button('Create run').click()
        const get = async (path) =>
          (await page.request.get(url + '/api/' + path, { headers: { 'X-Foundry': '1' } })).json()
        const factory = (await get('factories')).list[0].id
        async function until(check) {
          for (let i = 0; i < 100; i++) {
            const { runs } = await get(factory)
            if (check(runs)) return runs
            if (runs.some((r) => r.status === 'Failed'))
              throw Error(runs.find((r) => r.error)?.error || 'Run failed')
            await delay(150)
          }
          assert.fail('Timed out waiting for a run')
        }
        const [proposal, review] = await until(
          (runs) => runs.length === 2 && runs[1].status === 'Completed',
        )
        assert.equal(proposal.proposal.parentId, review.id)
        assert.equal(proposal.status, 'Waiting')
        assert.equal(proposal.worktree, undefined)
        assert.equal(review.hasPatch, false)
        const replay = await page.request.post(url + '/api/' + factory + '/runs', {
          headers: { 'X-Foundry': '1' },
          data: { benchmark: { runId: review.id, model: '' } },
        })
        assert.equal(replay.status(), 400)
        assert.match((await replay.json()).error, /completed original pipeline run/)
        await button('Close').click()
        await button('Benchmarks').click()
        await page.getByText(/Improvement reviews can’t be replayed/).waitFor()
        assert.equal(await button('New benchmark').count(), 0)
        await page.goto(url + '/inbox?filter=Approvals&thread=' + proposal.id)
        await page.getByText('The selected row is replaced.').waitFor()
        await button('Approve follow-up').click()
        const [started] = await until((runs) => runs[0].status === 'Waiting' && !runs[0].intake)
        assert.equal(started.stage, 'Review')
        assert.ok(started.hasPatch && started.worktree !== review.worktree)
        console.log('Passed review-only agent MCP proposal, Inbox approval and downstream review gate')

        await button('All factories').click()
        await button('New factory').click()
        await page.getByLabel('Factory name').fill('Documentation')
        await button('Describe your workflow').click()
        await page.route('**/api/blueprint/draft', (route) =>
          route.fulfill({
            json: {
              agents: [
                {
                  stage: 'Review docs',
                  name: 'Piper',
                  instructions: 'Read the README and summarize setup gaps.',
                  write: false,
                  gate: true,
                  reviewer: true,
                },
              ],
              context: 'Read only.',
              pending: ['Connect the issue tracker.'],
            },
          }),
        )
        await page.getByLabel('How does your team work?').fill('Review our docs. Wait for my approval.')
        await button('Draft blueprint').click()
        await page.getByText('Connect the issue tracker.').waitFor()
        assert.equal((await get('factories')).list.length, 1)
        await dialog.getByLabel('Agent', { exact: true }).fill('River')
        await button('Approve and create factory').click()
        await button('Switch factory · Documentation').click()
        const sibling = (await get('factories')).list.find((f) => f.name === 'Documentation')
        assert.equal(new URL(page.url()).searchParams.get('factory'), sibling.id)
        assert.equal((await get(sibling.id)).config.agents[0].name, 'River')
        await button('All factories').click()
        const card = page.getByRole('article', { name: 'Documentation', exact: true })
        const manage = async (state, action) => {
          await card.getByRole('button', { name: 'Manage' }).click()
          await page.getByLabel('Factory status', { exact: true }).selectOption(state)
          await button(action).click()
        }
        await manage('paused', 'Pause factory')
        await card.getByText('paused', { exact: true }).waitFor()
        await manage('archived', 'Archive factory')
        await page.getByRole('button', { name: /Show archived/ }).click()
        await manage('active', 'Resume factory')
        await card.getByText('active', { exact: true }).waitFor()
        await page.goto(url + '/runs')
        await button('Switch factory · Paper Mill').waitFor()
        assert.equal((await get(factory)).runs.length, 2)
        console.log('Passed project factory draft approval, switching, pause, archive and restore')
      }
      await page.close()
    }
    assert.deepEqual(errors, [])
    console.log(
      custom
        ? 'Passed custom onboarding, Blueprint guide, stage creation and persistence'
        : 'Passed project onboarding, CRT effects, reduced motion, mobile layout, navigation and persisted setup',
    )
  } finally {
    await browser?.close()
    if (child.exitCode === null) {
      child.kill()
      await once(child, 'exit')
    }
    for (const line of git('worktree', 'list', '--porcelain').toString().split('\n')) {
      if (!line.startsWith('worktree ') || !line.includes('/.codex/worktrees/factory-')) continue
      const path = line.slice(9)
      git('worktree', 'remove', '--force', path)
      rmdirSync(resolve(path, '..'))
    }
    rmSync(cwd, { force: true, recursive: true })
  }
}

await verifySetup(true)
await verifySetup(false)
