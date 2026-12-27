import React, { useEffect, useState } from 'react'
import { Plus, Check, Stack, Key, ShieldCheck, ArrowRight, Trash } from '@phosphor-icons/react'
import { ChangeOwnerAccess } from './OwnerAccess'
import { api, Modal, useApp, Form, Select, Toggle, Submit } from './common'

export function Workspaces() {
  const { root, change, open, f, perform, notify, busy } = useApp()
  const [members, set] = useState([]),
    [name, N] = useState(''),
    [role, R] = useState('viewer'),
    [token, T] = useState('')
  const admin = root.actor.role === 'admin'
  const path = 'workspaces/' + f.workspace
  async function refresh() {
    set((await api(path)).members)
  }
  useEffect(() => {
    if (admin && f.workspace) refresh().catch((e) => notify(e.message, true))
  }, [path])
  const current = root.workspaces.find((w) => w.id === f.workspace)
  return (
    <Modal title={root.nativeServer ? 'Owner access' : root.project ? 'Team access' : 'Workspaces'}>
      {!root.project && (
        <div className="results">
          {root.workspaces.map((w) => (
            <button
              key={w.id}
              onClick={() => change(root.list.find((x) => x.workspace === w.id)?.id || '', w.id)}
            >
              <Stack />
              <div className="grow">
                <b>{w.name}</b>
                <p className="small">
                  {w.isolated ? 'Docker isolation' : 'Local · Machine sign-ins'} ·{' '}
                  {root.list.filter((x) => x.workspace === w.id).length}{' '}
                  {root.list.filter((x) => x.workspace === w.id).length === 1 ? 'factory' : 'factories'}
                </p>
              </div>
              {w.id === f.workspace ? <Check color="var(--lime)" /> : <ArrowRight />}
            </button>
          ))}
        </div>
      )}
      {!root.project && root.actor.owner && (
        <button className="btn" onClick={() => open('New workspace')}>
          <Plus />
          New workspace
        </button>
      )}
      {root.selfHosted && root.actor.owner && <ChangeOwnerAccess />}
      {current && (
        <section className="panel pad">
          <h3 className="flex">
            <ShieldCheck />
            {current.name} access
          </h3>
          <p>
            Your role is {root.actor.owner ? 'runner owner' : root.actor.role}. Access covers all
            factories in this workspace.
          </p>
          {current.isolated && (
            <p>
              Each stage runs in its own Docker container. Only this team’s CLI profile persists between
              runs. The runner owner manages sign-ins.
            </p>
          )}
          {root.nativeServer ? (
            <p>
              Native agents run under this server account. Team keys are disabled. Use a Docker
              deployment to share access.
            </p>
          ) : root.actor.local ? (
            <>
              <p>Local access is open to this machine. Require sign-in before issuing workspace keys.</p>
              <button className="btn" onClick={() => open('Enable sign-in')}>
                <Key />
                Enable sign-in
              </button>
            </>
          ) : (
            admin && (
              <>
                <p>
                  Workspace keys are separate from runner accounts. Operators can start jobs and approve
                  changes. Administrators can also edit blueprints, manage keys and request connections.
                </p>
                {members.map((m) => (
                  <div className="between" key={m.id}>
                    <span>
                      {m.name} · {m.role}
                    </span>
                    {root.actor.member !== m.id && (
                      <button
                        className="icon"
                        aria-label={'Revoke ' + m.name}
                        disabled={busy}
                        onClick={() =>
                          confirm('Revoke access for ' + m.name + '?') &&
                          perform(() => api(path + '/members/' + m.id, null, 'DELETE'), refresh)
                        }
                      >
                        <Trash />
                      </button>
                    )}
                  </div>
                ))}
                <Form
                  submit={() =>
                    perform(
                      () => api(path + '/members', { name, role }),
                      (r) => {
                        T(r.token)
                        N('')
                        refresh()
                      },
                    )
                  }
                >
                  <div className="columns">
                    <label>
                      Member name
                      <input value={name} required maxLength={64} onChange={(e) => N(e.target.value)} />
                    </label>
                    <label>
                      Role
                      <Select label="Role" value={role} onChange={R}>
                        {['viewer', 'operator', 'admin'].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </Select>
                    </label>
                  </div>
                  <button disabled={busy || !name.trim()} className="btn">
                    <Key />
                    Issue workspace key
                  </button>
                  {token && (
                    <>
                      <p>Save this key privately. It is shown once.</p>
                      <code>{token}</code>
                    </>
                  )}
                </Form>
              </>
            )
          )}
        </section>
      )}
      {!root.actor.local && (
        <button
          className="btn"
          onClick={async () => {
            await api('logout', {})
            location.reload()
          }}
        >
          Sign out
        </button>
      )}
    </Modal>
  )
}
export function EnableSignIn() {
  const { perform } = useApp()
  const [token] = useState(() =>
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => n.toString(16).padStart(2, '0')).join(
      '',
    ),
  )
  const [saved, S] = useState(false)
  return (
    <Modal title="Enable sign-in">
      <Form
        submit={() =>
          saved &&
          perform(
            () => api('secure', { token }),
            () => location.reload(),
          )
        }
      >
        <p>
          Save this owner key in a password manager. It unlocks every workspace. Enabling sign-in ends
          anonymous access and requires the key at your next login.
        </p>
        <p>
          Enabling sign-in also moves Personal to Docker for future executions. You’ll need fresh CLI
          sign-ins there. Local stdio tools must be installed in the worker image.
        </p>
        <code>{token}</code>
        <Toggle value={saved} set={S}>
          I saved my owner key
        </Toggle>
        <Submit disabled={!saved}>Require sign-in</Submit>
      </Form>
    </Modal>
  )
}
export function NewWorkspace() {
  const { perform, change } = useApp()
  const [name, N] = useState('')
  return (
    <Modal title="New workspace">
      <Form
        submit={() =>
          perform(
            () => api('workspaces', { name }),
            (w) => change('', w.id),
          )
        }
      >
        <label>
          Workspace name
          <input autoFocus required maxLength={48} value={name} onChange={(e) => N(e.target.value)} />
        </label>
        <section className="panel pad">
          <h3 className="flex">
            <ShieldCheck color="var(--lime)" />
            Docker isolation
          </h3>
          <p>
            Each stage gets a temporary container and a private checkout. This team has its own CLI
            sign-ins, MCP connections, factories and activity.
          </p>
          <p>
            Start Docker and build the worker image once. Open CLI sign-ins in the new workspace to
            connect Claude Code or Codex.
          </p>
        </section>
        <Submit>Create workspace</Submit>
      </Form>
    </Modal>
  )
}
