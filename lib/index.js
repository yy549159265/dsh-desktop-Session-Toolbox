/**
 * Session Toolbox — node half.
 *
 * Provides the single host capability the toolbox needs that the shipped UI
 * does not: permanently deleting a session's durable log.
 *
 * DSH ships rename / fork / archive for sessions but no delete API. This
 * plugin implements deletion at the storage layer: it resolves the session's
 * JSONL log through `sessionPersistence.locate()` and removes the file, then
 * best-effort cleans the workspace accounting (`WorkspaceEntity.detachSession`).
 * Live sessions (in the in-memory store) are refused — deleting a running
 * session's file would be re-created on the next flush, and tearing down a live
 * agent is not a public contract.
 *
 * Service access follows the shipped desktop-shell pattern: hard dependencies
 * declared via `inject` and read as `ctx.<name>` (plain `ctx.get()` does not
 * resolve services outside the plugin's visible scope in this composition).
 *
 * The browser half calls this over a JSON web route (same-origin; the
 * application/json content-type fence mirrors the official /api fence so a
 * cross-origin simple POST cannot trigger deletion).
 */
import { rm } from 'node:fs/promises'
import { basename, dirname } from 'node:path'

const name = 'session-toolbox'
const inject = ['webServer', 'sessionPersistence', 'sessions', 'workspaceRegistry']

function apply(ctx) {
  const sendJson = (res, status, body) => {
    const text = JSON.stringify(body)
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-cache',
    })
    res.end(text)
  }

  const readJsonBody = async (req) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    try {
      return JSON.parse(raw)
    } catch {
      return null
    }
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/session-toolbox/api/delete-session',
    handler: async (req, res) => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { ok: false, reason: 'method' })
        return
      }
      const mediaType = (req.headers['content-type'] ?? '').split(';', 1)[0]
      if (mediaType !== 'application/json') {
        sendJson(res, 415, { ok: false, reason: 'content-type' })
        return
      }
      const body = await readJsonBody(req)
      const sessionId = body !== null && typeof body.sessionId === 'string' ? body.sessionId : ''
      if (sessionId === '') {
        sendJson(res, 400, { ok: false, reason: 'bad-request' })
        return
      }

      if (ctx.sessions.get(sessionId) !== undefined) {
        // Live session: its log is re-created on the next flush; refuse.
        sendJson(res, 200, { ok: false, reason: 'live' })
        return
      }

      try {
        const headers = await ctx.sessionPersistence.list()
        const header = headers.find((entry) => entry.id === sessionId)
        if (header === undefined) {
          sendJson(res, 200, { ok: false, reason: 'not-found' })
          return
        }
        const location = ctx.sessionPersistence.locate(header)
        if (location === undefined) {
          sendJson(res, 500, { ok: false, reason: 'error', message: 'no storage location' })
          return
        }
        // Each session lives in its own directory holding the (possibly
        // zstd-compressed) JSONL log — remove the whole session directory.
        // Guard the layout invariant: the directory must be named after the
        // session id so a storage-layout drift can never widen the deletion.
        const sessionDirPath = dirname(location.path)
        if (basename(sessionDirPath) !== sessionId) {
          sendJson(res, 500, { ok: false, reason: 'error', message: 'unexpected storage layout' })
          return
        }
        await rm(sessionDirPath, { recursive: true, force: true })
      } catch (error) {
        console.error('session-toolbox: delete failed', error)
        sendJson(res, 500, {
          ok: false,
          reason: 'error',
          message: error instanceof Error ? error.message : String(error),
        })
        return
      }

      try {
        for (const entity of ctx.workspaceRegistry.list()) {
          if (entity.sessionIds.includes(sessionId)) await entity.detachSession(sessionId)
        }
      } catch (error) {
        // Accounting cleanup is best-effort; a stale workspace id is invisible
        // because both the entity getter and the browser filter unknown ids.
        console.warn('session-toolbox: workspace detach failed', error)
      }

      sendJson(res, 200, { ok: true })
    },
  }), 'session-toolbox: delete-session route')
}

export { apply, inject, name }
