window.__ModuleLoader__.load({
  id: "session-toolbox",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
    const React = require("react");

    const inject = ["slots"];

    function apply(ctx) {
      // ================= 包内共享状态 =================
      const listeners = new Set()
      // 「删除提示」关闭后记住（localStorage，跨刷新保留；不可用时仅本次会话内记住）
      let hintDismissed = false
      try {
        if (typeof window !== 'undefined' && window.localStorage !== null && typeof window.localStorage === 'object') {
          hintDismissed = window.localStorage.getItem('session-toolbox.hint-dismissed') === '1'
        }
      } catch (e) { hintDismissed = false }
      let store = {
        open: false, closing: false, openSeq: 0,
        sessionId: null, questions: [], activeKey: null,
        tab: 'questions', notice: '', confirmId: null, busyId: null,
        collapsedGroups: [],
        hintDismissed: hintDismissed,
      }
      const getState = () => store
      const setStore = (patch) => {
        store = Object.assign({}, store, patch)
        for (const listener of listeners) listener()
      }
      const subscribe = (listener) => {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      }

      const requestClose = () => {
        if (store.open && !store.closing) setStore({ closing: true })
      }
      const openPanel = () => {
        if (store.open || store.closing) return
        setStore({ open: true, closing: false, openSeq: store.openSeq + 1 })
      }

      // ================= 工具函数 =================
      const extractText = (data) => {
        if (data === null || typeof data !== 'object') return ''
        const content = Array.isArray(data.content) ? data.content : []
        let text = ''
        for (const block of content) {
          if (block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string') text += block.text
        }
        return text
      }

      const formatTime = (time) => {
        if (typeof time !== 'number' || !Number.isFinite(time)) return ''
        const date = new Date(time)
        const pad = (n) => String(n).padStart(2, '0')
        return pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
      }

      const jumpTo = (key) => {
        let row = null
        for (const candidate of document.querySelectorAll('[data-chat-anchor-key]')) {
          if (candidate.getAttribute('data-chat-anchor-key') === key) { row = candidate; break }
        }
        if (row === null) return
        const port = row.closest('[data-conversation-scroll]')
        const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
        if (port !== null && typeof port.scrollTo === 'function') {
          const targetTop = Math.max(0, port.scrollTop + row.getBoundingClientRect().top - port.getBoundingClientRect().top - 24)
          port.scrollTo({ top: targetTop, behavior: reduced ? 'auto' : 'smooth' })
        } else if (typeof row.scrollIntoView === 'function') {
          row.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })
        }
        row.classList.remove('qnav-flash-row')
        void row.offsetWidth
        row.classList.add('qnav-flash-row')
        setTimeout(() => { row.classList.remove('qnav-flash-row') }, 1500)
        setStore({ activeKey: key })
      }

      // ================= 样式 =================
      const styleEl = document.createElement('style')
      styleEl.dataset.plugin = 'session-toolbox'
      styleEl.textContent = `
/* session-toolbox */
.qnav-trigger {
  display: inline-flex; align-items: center; gap: 6px;
  height: 28px; padding: 0 9px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.25));
  background: var(--dsw-alias-bg-layer-1, transparent);
  color: var(--dsw-alias-label-secondary, #888);
  font-size: 12px; font-weight: 500; line-height: 1; cursor: pointer;
  transition: color .2s ease, border-color .2s ease, box-shadow .25s ease, transform .15s ease;
}
.qnav-trigger:hover {
  color: var(--dsw-alias-brand-primary, #4c6fff);
  border-color: var(--dsw-alias-brand-primary, #4c6fff);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary, #4c6fff) 14%, transparent);
}
.qnav-trigger:active { transform: scale(.95); }
.qnav-trigger:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4c6fff); outline-offset: 2px; }
.qnav-icon { display: block; flex: none; }
.qnav-trigger:hover .qnav-icon { animation: qnav-nudge .55s ease; }
.qnav-badge {
  min-width: 16px; height: 16px; padding: 0 4px; border-radius: 999px;
  background: var(--dsw-alias-brand-primary, #4c6fff); color: #fff;
  font-size: 10px; font-weight: 700; line-height: 16px; text-align: center;
  animation: qnav-pop .4s cubic-bezier(.34, 1.56, .64, 1);
}
@keyframes qnav-pop { from { transform: scale(.3); opacity: 0; } to { transform: scale(1); opacity: 1; } }
@keyframes qnav-nudge { 0%, 100% { transform: translateY(0); } 40% { transform: translateY(-2px); } 70% { transform: translateY(1px); } }

.qnav-backdrop { position: fixed; inset: 0; z-index: 9980; pointer-events: auto; background: transparent; }

.qnav-panel {
  position: fixed; top: 60px; right: 14px; z-index: 9981;
  width: min(344px, calc(100vw - 28px)); max-height: calc(100vh - 128px);
  display: flex; flex-direction: column;
  background: var(--dsw-alias-bg-overlay, #fff);
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.2));
  border-radius: 16px;
  box-shadow: 0 18px 48px -12px rgba(0, 0, 0, .38), 0 2px 8px rgba(0, 0, 0, .12);
  overflow: hidden;
  animation: qnav-enter .5s cubic-bezier(.22, 1.28, .36, 1) both;
}
.qnav-panel.qnav-closing { animation: qnav-exit .3s ease-in forwards; pointer-events: none; }
@keyframes qnav-enter { from { opacity: 0; transform: translateX(56px) scale(.94); } to { opacity: 1; transform: translateX(0) scale(1); } }
@keyframes qnav-exit { from { opacity: 1; transform: translateX(0) scale(1); } to { opacity: 0; transform: translateX(56px) scale(.94); } }

.qnav-head {
  flex: none; display: flex; align-items: center; gap: 8px;
  padding: 11px 12px 10px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.16));
}
.qnav-tabs { flex: 1; display: flex; align-items: center; gap: 4px; min-width: 0; }
.qnav-tab {
  flex: none; height: 26px; padding: 0 12px; border-radius: 999px;
  border: 1px solid transparent; background: transparent;
  color: var(--dsw-alias-label-secondary, #888);
  font-size: 12px; font-weight: 600; cursor: pointer;
  transition: background .15s ease, color .15s ease, border-color .15s ease;
}
.qnav-tab:hover { color: var(--dsw-alias-label-primary, #222); background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,.06)); }
.qnav-tab.qnav-tab-active {
  color: var(--dsw-alias-brand-primary, #4c6fff);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4c6fff) 10%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, #4c6fff) 26%, transparent);
}
.qnav-head-count {
  flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary, #888);
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.1));
  padding: 2px 8px; border-radius: 999px;
}
.qnav-close {
  flex: none; display: grid; place-items: center; width: 24px; height: 24px;
  border: none; border-radius: 8px; background: transparent;
  color: var(--dsw-alias-label-secondary, #888); cursor: pointer;
  transition: background .15s ease, color .15s ease, transform .25s cubic-bezier(.34, 1.56, .64, 1);
}
.qnav-close:hover { background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.12)); color: var(--dsw-alias-label-primary, #222); transform: rotate(90deg); }

.qnav-list { flex: 1; overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 4px; }
.qnav-item {
  position: relative; overflow: hidden;
  display: flex; align-items: flex-start; gap: 10px;
  width: 100%; text-align: left; padding: 10px; border-radius: 12px;
  border: 1px solid transparent; background: transparent;
  color: var(--dsw-alias-label-primary, #222); cursor: pointer;
  animation: qnav-item-in .45s cubic-bezier(.22, 1.2, .36, 1) backwards;
  transition: background .18s ease, border-color .18s ease, transform .18s ease;
}
@keyframes qnav-item-in { from { opacity: 0; transform: translateX(26px); } to { opacity: 1; transform: translateX(0); } }
.qnav-item:hover { background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,.06)); border-color: var(--dsw-alias-border-l1, rgba(128,128,128,.2)); transform: translateX(3px); }
.qnav-item:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4c6fff); outline-offset: -2px; }
.qnav-num {
  flex: none; width: 22px; height: 22px; margin-top: 1px;
  display: grid; place-items: center; border-radius: 8px;
  font-size: 10px; font-weight: 700;
  color: var(--dsw-alias-label-secondary, #888);
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.1));
  transition: background .2s ease, color .2s ease, transform .25s cubic-bezier(.34, 1.56, .64, 1);
}
.qnav-item:hover .qnav-num, .qnav-item.qnav-active .qnav-num {
  background: var(--dsw-alias-brand-primary, #4c6fff); color: #fff;
  transform: scale(1.1) rotate(-4deg);
}
.qnav-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.qnav-text {
  font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-primary, #222);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  overflow: hidden; word-break: break-word;
}
.qnav-time { font-size: 10px; color: var(--dsw-alias-label-secondary, #999); font-variant-numeric: tabular-nums; }

.qnav-item.qnav-active {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4c6fff) 9%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, #4c6fff) 32%, transparent);
}
.qnav-item.qnav-active::before {
  content: ''; position: absolute; left: 0; top: 22%; bottom: 22%; width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--dsw-alias-brand-primary, #4c6fff);
  animation: qnav-pulse 1.6s ease-in-out infinite;
}
@keyframes qnav-pulse {
  0%, 100% { opacity: 1; box-shadow: 0 0 8px var(--dsw-alias-brand-primary, #4c6fff); }
  50% { opacity: .4; box-shadow: 0 0 0 transparent; }
}

.qnav-ripple {
  position: absolute; left: 50%; top: 50%;
  width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4c6fff) 42%, transparent);
  transform: scale(0); opacity: 0; pointer-events: none;
}
.qnav-item:active .qnav-ripple { animation: qnav-ripple .55s ease-out; }
@keyframes qnav-ripple { 0% { transform: scale(0); opacity: .85; } 100% { transform: scale(26); opacity: 0; } }

.qnav-empty {
  padding: 34px 16px; display: flex; flex-direction: column; align-items: center; gap: 12px;
  color: var(--dsw-alias-label-secondary, #999); font-size: 12px;
}
.qnav-empty-dots { display: flex; gap: 6px; }
.qnav-empty-dots i { width: 8px; height: 8px; border-radius: 50%; background: var(--dsw-alias-brand-primary, #4c6fff); animation: qnav-wave 1.2s ease-in-out infinite; }
.qnav-empty-dots i:nth-child(2) { animation-delay: .15s; }
.qnav-empty-dots i:nth-child(3) { animation-delay: .3s; }
@keyframes qnav-wave { 0%, 60%, 100% { transform: translateY(0); opacity: .35; } 30% { transform: translateY(-6px); opacity: 1; } }

.qnav-flash-row { border-radius: 10px; animation: qnav-flash 1.5s ease-out; }
@keyframes qnav-flash {
  0% {
    outline: 2px solid var(--dsw-alias-brand-primary, #4c6fff); outline-offset: 8px;
    background-color: color-mix(in srgb, var(--dsw-alias-brand-primary, #4c6fff) 16%, transparent);
  }
  60% {
    outline: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary, #4c6fff) 45%, transparent); outline-offset: 2px;
  }
  100% { outline: 2px solid transparent; outline-offset: 16px; background-color: transparent; }
}

/* ---- 会话管理 ---- */
.sess-list { flex: 1; overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 4px; }
.sess-row {
  display: flex; align-items: center; gap: 8px;
  padding: 9px 10px; border-radius: 12px;
  border: 1px solid transparent; background: transparent;
  transition: background .18s ease, border-color .18s ease;
}
.sess-row:hover { background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,.06)); border-color: var(--dsw-alias-border-l1, rgba(128,128,128,.18)); }
.sess-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.sess-title {
  font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary, #222);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.sess-meta { font-size: 10px; color: var(--dsw-alias-label-secondary, #999); font-variant-numeric: tabular-nums; }
.sess-badges { display: flex; align-items: center; gap: 4px; flex: none; }
.sess-badge {
  flex: none; font-size: 10px; font-weight: 600; line-height: 1;
  padding: 3px 7px; border-radius: 999px;
  color: var(--dsw-alias-label-secondary, #888);
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.1));
}
.sess-badge.sess-badge-current { color: var(--dsw-alias-brand-primary, #4c6fff); background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4c6fff) 12%, transparent); }
.sess-badge.sess-badge-running { color: #d97706; background: rgba(217,119,6,.12); }
.sess-badge.sess-badge-archived { color: var(--dsw-alias-label-secondary, #888); }
.sess-delete {
  flex: none; height: 26px; padding: 0 10px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.25));
  background: transparent; color: var(--dsw-alias-label-secondary, #888);
  font-size: 11px; font-weight: 600; cursor: pointer;
  transition: color .15s ease, border-color .15s ease, background .15s ease, box-shadow .2s ease;
}
.sess-delete:hover:not(:disabled) { color: #dc2626; border-color: rgba(220,38,38,.45); background: rgba(220,38,38,.06); }
.sess-delete:focus-visible { outline: 2px solid #dc2626; outline-offset: 1px; }
.sess-delete:disabled { opacity: .45; cursor: not-allowed; }
.sess-delete.sess-delete-confirm {
  color: #fff; border-color: transparent;
  background: #dc2626;
  box-shadow: 0 0 0 3px rgba(220,38,38,.18);
  animation: qnav-pop .3s cubic-bezier(.34, 1.56, .64, 1);
}
.sess-delete.sess-delete-confirm:hover:not(:disabled) { color: #fff; background: #b91c1c; border-color: transparent; }
.sess-notice {
  flex: none; display: flex; align-items: flex-start; gap: 8px;
  margin: 6px 10px 10px; padding: 9px 10px; border-radius: 10px;
  font-size: 11px; line-height: 1.55;
  color: #92400e;
  background: rgba(245,158,11,.1);
  border: 1px solid rgba(245,158,11,.28);
}
.sess-notice-icon { flex: none; margin-top: 1px; color: #d97706; }
.sess-notice-text { flex: 1; min-width: 0; }
.sess-notice-close {
  flex: none; display: grid; place-items: center; width: 20px; height: 20px;
  border: none; border-radius: 6px; background: transparent;
  color: inherit; opacity: .55; cursor: pointer;
  transition: opacity .15s ease, background .15s ease;
}
.sess-notice-close:hover { opacity: 1; background: rgba(245,158,11,.2); }
.sess-notice-close:focus-visible { outline: 2px solid rgba(245,158,11,.6); outline-offset: 1px; }
.sess-group { display: flex; flex-direction: column; gap: 2px; margin-top: 4px; }
.sess-group:first-child { margin-top: 0; }
.sess-group-head {
  display: flex; align-items: center; gap: 6px; width: 100%; min-width: 0;
  padding: 8px 10px 4px;
  border: none; background: transparent; text-align: left;
  font: inherit; color: inherit; cursor: pointer;
  border-radius: 10px;
  transition: background .15s ease;
}
.sess-group-head:hover { background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,.05)); }
.sess-group-head:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4c6fff); outline-offset: 1px; }
.sess-chevron {
  flex: none; display: block;
  color: var(--dsw-alias-label-secondary, #888);
  transition: transform .2s ease;
}
.sess-chevron.sess-chevron-closed { transform: rotate(-90deg); }
.sess-group-title {
  flex: none; max-width: 45%; font-size: 11px; font-weight: 700;
  color: var(--dsw-alias-label-primary, #222);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.sess-group-path {
  flex: 1; min-width: 0; font-size: 10px; font-weight: 400;
  color: var(--dsw-alias-label-secondary, #999);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.sess-group-count {
  flex: none; font-size: 10px; font-weight: 600;
  color: var(--dsw-alias-label-secondary, #888);
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.1));
  padding: 1px 7px; border-radius: 999px;
}
.qnav-notice {
  flex: none; margin: 6px 10px 0; padding: 8px 10px; border-radius: 10px;
  font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-primary, #222);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4c6fff) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary, #4c6fff) 24%, transparent);
}

.qnav-list::-webkit-scrollbar, .sess-list::-webkit-scrollbar { width: 8px; }
.qnav-list::-webkit-scrollbar-thumb, .sess-list::-webkit-scrollbar-thumb {
  background: var(--dsw-alias-border-l2, rgba(128,128,128,.3)); border-radius: 999px;
  border: 2px solid transparent; background-clip: padding-box;
}
.qnav-list::-webkit-scrollbar-track, .sess-list::-webkit-scrollbar-track { background: transparent; }

@media (prefers-reduced-motion: reduce) {
  .qnav-trigger, .qnav-close, .qnav-num, .qnav-item, .qnav-ripple { transition: none; }
  .qnav-trigger:hover .qnav-icon, .qnav-badge, .qnav-panel, .qnav-panel.qnav-closing,
  .qnav-item, .qnav-item.qnav-active::before, .qnav-item:active .qnav-ripple,
  .qnav-empty-dots i, .qnav-flash-row, .sess-delete.sess-delete-confirm { animation: none !important; }
}
`
      document.head.appendChild(styleEl)
      ctx.effect(() => () => { styleEl.remove() })

      // ================= 会话头部按钮（工具箱入口） =================
      function ToolboxButton(props) {
        if (typeof props.useSession !== 'function') return null
        const rawOrder = props.useSession((s) => s.chat.order)
        const nodeStore = props.useSession((s) => s.chat.nodes)
        const order = Array.isArray(rawOrder) ? rawOrder : []

        const questions = []
        if (nodeStore !== undefined && typeof nodeStore.get === 'function') {
          for (const key of order) {
            const node = nodeStore.get(key)
            if (node === undefined) continue
            if (node.kind !== 'user' && node.kind !== 'steering') continue
            const text = extractText(node.data)
            if (text.trim() === '') continue
            questions.push({
              key: node.key,
              text: text,
              time: node.data !== null && typeof node.data === 'object' ? node.data.time : undefined,
            })
          }
        }

        React.useEffect(() => {
          const sessionId = props.sessionId
          setStore({ sessionId: sessionId, questions: questions })
          return () => {
            setTimeout(() => {
              if (getState().sessionId === sessionId && getState().questions === questions) {
                setStore({ open: false, closing: false, sessionId: null, questions: [], activeKey: null })
              }
            }, 0)
          }
        }, [props.sessionId, order])

        const [isOpen, setIsOpen] = React.useState(getState().open)
        React.useEffect(() => subscribe(() => {
          const next = getState().open
          setIsOpen((prev) => (prev === next ? prev : next))
        }), [])

        const toggle = () => {
          if (getState().open || getState().closing) requestClose()
          else openPanel()
        }

        return React.createElement('button', {
          type: 'button',
          className: 'qnav-trigger',
          title: '会话工具箱（问题导航 · 会话管理）',
          'aria-label': '会话工具箱',
          'aria-expanded': isOpen,
          onClick: toggle,
        },
          React.createElement('svg', { className: 'qnav-icon', viewBox: '0 0 16 16', width: 15, height: 15, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', 'aria-hidden': true },
            React.createElement('path', { d: 'M2.5 3.5h11M2.5 8h11M2.5 12.5h11' }),
            React.createElement('circle', { cx: 6.2, cy: 3.5, r: 1.7, fill: 'currentColor', stroke: 'none' }),
            React.createElement('circle', { cx: 10.4, cy: 8, r: 1.7, fill: 'currentColor', stroke: 'none' }),
            React.createElement('circle', { cx: 5.4, cy: 12.5, r: 1.7, fill: 'currentColor', stroke: 'none' })),
          React.createElement('span', { className: 'qnav-badge', key: 'qnav-badge-' + questions.length }, String(questions.length)),
        )
      }

      // ================= 问题导航内容 =================
      function QuestionBody({ questions, activeKey, openSeq }) {
        if (questions.length === 0) {
          return React.createElement('div', { className: 'qnav-empty' },
            React.createElement('div', { className: 'qnav-empty-dots' },
              React.createElement('i', null), React.createElement('i', null), React.createElement('i', null)),
            React.createElement('span', null, '还没有问题，发送第一条消息开始对话吧'))
        }
        return React.createElement('div', { className: 'qnav-list', key: 'qnav-list-' + openSeq },
          questions.map((question, index) => React.createElement('button', {
            key: question.key,
            type: 'button',
            className: 'qnav-item' + (question.key === activeKey ? ' qnav-active' : ''),
            style: { animationDelay: (index * 45) + 'ms' },
            onClick: () => jumpTo(question.key),
          },
            React.createElement('span', { className: 'qnav-num' }, String(index + 1)),
            React.createElement('span', { className: 'qnav-copy' },
              React.createElement('span', { className: 'qnav-text' }, question.text),
              React.createElement('span', { className: 'qnav-time' }, formatTime(question.time))),
            React.createElement('span', { className: 'qnav-ripple' }),
          )))
      }

      // ================= 会话管理 =================
      function SessionBody({ useSessions, useWorkspaces, state }) {
        const ids = useSessions((s) => s.ids)
        const byId = useSessions((s) => s.byId)
        const current = useSessions((s) => s.current)
        const archivedIds = useWorkspaces((s) => s.archivedSessionIds)
        const workspaces = useWorkspaces((s) => s.items)

        const archived = new Set(Array.isArray(archivedIds) ? archivedIds : [])

        // sessionId -> workspace（按工作区归属分组，避免不同工作区里同题会话分不清）
        const workspaceBySession = new Map()
        if (Array.isArray(workspaces)) {
          for (const ws of workspaces) {
            if (ws === null || typeof ws !== 'object') continue
            if (!Array.isArray(ws.sessionIds)) continue
            for (const sid of ws.sessionIds) {
              if (!workspaceBySession.has(sid)) workspaceBySession.set(sid, ws)
            }
          }
        }

        const rows = []
        if (Array.isArray(ids)) {
          for (const id of ids) {
            const summary = byId !== null && typeof byId === 'object' ? byId[id] : undefined
            if (summary === undefined) continue
            if (summary.origin === 'subagent') continue
            if (summary.blank === true) continue
            rows.push({
              id: id,
              title: typeof summary.displayTitle === 'string' && summary.displayTitle !== '' ? summary.displayTitle : (typeof summary.cwd === 'string' ? summary.cwd : id),
              updatedAt: summary.updatedAt,
              running: summary.running === true,
              current: id === current,
              archived: archived.has(id),
              workspace: workspaceBySession.get(id),
              cwd: typeof summary.cwd === 'string' ? summary.cwd : '',
            })
          }
        }
        // 兜底归属：cwd === workspace.path
        if (Array.isArray(workspaces)) {
          for (const row of rows) {
            if (row.workspace !== undefined || row.cwd === '') continue
            for (const ws of workspaces) {
              if (ws !== null && typeof ws === 'object' && ws.path === row.cwd) { row.workspace = ws; break }
            }
          }
        }
        rows.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))

        React.useEffect(() => {
          if (state.confirmId === null) return
          const timer = setTimeout(() => {
            if (getState().confirmId === state.confirmId) setStore({ confirmId: null })
          }, 4000)
          return () => clearTimeout(timer)
        }, [state.confirmId])

        const onDeleteClick = (id) => {
          if (state.busyId !== null) return
          if (state.confirmId === id) {
            const target = id
            setStore({ busyId: target, confirmId: null, notice: '' })
            fetch('/session-toolbox/api/delete-session', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ sessionId: target }),
            }).then((res) => res.json().catch(() => null)).then((data) => {
              if (data !== null && data.ok === true) {
                setStore({ busyId: null, notice: '已删除该会话，正在刷新会话列表…' })
                setTimeout(() => { window.location.reload() }, 500)
              } else if (data !== null && data.reason === 'live') {
                setStore({ busyId: null, notice: '该会话正在运行中，请先切换到其他会话再删除' })
              } else if (data !== null && data.reason === 'not-found') {
                setStore({ busyId: null, notice: '会话已不存在，正在刷新列表…' })
                setTimeout(() => { window.location.reload() }, 500)
              } else {
                const message = data !== null && typeof data.message === 'string' ? data.message : '未知错误'
                setStore({ busyId: null, notice: '删除失败：' + message })
              }
            }).catch(() => {
              setStore({ busyId: null, notice: '删除失败：网络错误，请重试' })
            })
          } else {
            setStore({ confirmId: id, notice: '再次点击「确认删除」永久移除该会话（含日志文件）' })
          }
        }

        if (rows.length === 0) {
          return React.createElement('div', { className: 'qnav-empty' },
            React.createElement('span', null, '没有可管理的会话'))
        }

        // 分组：按工作区（保持工作区顺序），未归组的会话放最后；组可折叠展开
        const collapsed = new Set(Array.isArray(state.collapsedGroups) ? state.collapsedGroups : [])
        const toggleGroup = (key) => {
          const next = new Set(collapsed)
          if (next.has(key)) next.delete(key)
          else next.add(key)
          setStore({ collapsedGroups: [...next] })
        }

        const groups = []
        if (Array.isArray(workspaces)) {
          for (const ws of workspaces) {
            if (ws === null || typeof ws !== 'object') continue
            groups.push({
              key: ws.workspaceId,
              title: typeof ws.title === 'string' && ws.title !== '' ? ws.title : (typeof ws.path === 'string' ? ws.path : '工作区'),
              path: typeof ws.path === 'string' ? ws.path : '',
              rows: [],
            })
          }
        }
        groups.push({ key: 'ungrouped', title: '未分组会话', path: '', rows: [] })
        const groupByKey = new Map(groups.map((g) => [g.key, g]))
        for (const row of rows) {
          const key = row.workspace !== undefined ? row.workspace.workspaceId : 'ungrouped'
          const group = groupByKey.get(key)
          if (group === undefined) groupByKey.get('ungrouped').rows.push(row)
          else group.rows.push(row)
        }

        const children = []
        for (const group of groups) {
          if (group.rows.length === 0) continue
          const isCollapsed = collapsed.has(group.key)
          const groupHead = React.createElement('button', {
            key: 'head-' + group.key,
            type: 'button',
            className: 'sess-group-head',
            'aria-expanded': !isCollapsed,
            onClick: () => toggleGroup(group.key),
            title: isCollapsed ? '展开该工作区的会话' : '收起该工作区的会话',
          },
            React.createElement('svg', {
              className: 'sess-chevron' + (isCollapsed ? ' sess-chevron-closed' : ''),
              viewBox: '0 0 16 16', width: 14, height: 14,
              fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
              'aria-hidden': true,
            }, React.createElement('path', { d: 'M5 3l5 5-5 5' })),
            React.createElement('span', { className: 'sess-group-title', title: group.title }, group.title),
            group.path !== '' && React.createElement('span', { className: 'sess-group-path', title: group.path }, group.path),
            React.createElement('span', { className: 'sess-group-count' }, String(group.rows.length) + ' 个会话'),
          )
          const groupRows = isCollapsed ? [] : group.rows.map((row) => {
            const disabled = row.running || row.current || state.busyId !== null
            const confirming = state.confirmId === row.id
            const busy = state.busyId === row.id
            let label = '删除'
            if (busy) label = '删除中…'
            else if (confirming) label = '确认删除'
            return React.createElement('div', {
              key: row.id,
              className: 'sess-row',
            },
              React.createElement('div', { className: 'sess-main' },
                React.createElement('span', { className: 'sess-title', title: row.title }, row.title),
                React.createElement('span', { className: 'sess-meta' },
                  (row.current ? '当前会话 · ' : '') + formatTime(row.updatedAt))),
              React.createElement('div', { className: 'sess-badges' },
                row.running && React.createElement('span', { className: 'sess-badge sess-badge-running' }, '运行中'),
                row.archived && React.createElement('span', { className: 'sess-badge sess-badge-archived' }, '已归档')),
              React.createElement('button', {
                type: 'button',
                className: 'sess-delete' + (confirming ? ' sess-delete-confirm' : ''),
                disabled: disabled,
                title: row.running || row.current ? '运行中的会话不可删除' : '永久删除该会话',
                onClick: () => onDeleteClick(row.id),
              }, label),
            )
          })
          children.push(React.createElement('div', { key: 'g-' + group.key, className: 'sess-group' },
            groupHead,
            ...groupRows,
          ))
        }
        if (!state.hintDismissed) {
          children.push(React.createElement('div', { key: 'notice', className: 'sess-notice' },
            React.createElement('svg', { className: 'sess-notice-icon', viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
              React.createElement('path', { d: 'M8 1.8L15 13.5H1L8 1.8z' }),
              React.createElement('path', { d: 'M8 6.2v3.2' }),
              React.createElement('circle', { cx: 8, cy: 11.4, r: .7, fill: 'currentColor', stroke: 'none' })),
            React.createElement('span', { className: 'sess-notice-text' }, '注意：删除会永久移除该会话及其日志文件，且不可恢复；运行中 / 当前会话不可删除。'),
            React.createElement('button', {
              type: 'button',
              className: 'sess-notice-close',
              'aria-label': '关闭提示',
              title: '不再显示',
              onClick: () => {
                try {
                  if (typeof window !== 'undefined' && window.localStorage !== null && typeof window.localStorage === 'object') {
                    window.localStorage.setItem('session-toolbox.hint-dismissed', '1')
                  }
                } catch (e) { /* ignore */ }
                setStore({ hintDismissed: true })
              },
            },
              React.createElement('svg', { viewBox: '0 0 16 16', width: 12, height: 12, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', 'aria-hidden': true },
                React.createElement('path', { d: 'M3 3l10 10M13 3L3 13' }))),
          ))
        }

        return React.createElement('div', { className: 'sess-list' }, ...children)
      }

      // ================= 浮动面板（工具箱） =================
      function ToolboxPanel(props) {
        const [state, setState] = React.useState(getState)
        React.useEffect(() => subscribe(() => setState(getState())), [])
        const sessIds = props.useSessions((s) => s.ids)
        const sessBy = props.useSessions((s) => s.byId)
        const sessCurrent = props.useSessions((s) => s.current)

        const open = state.open
        const closing = state.closing

        React.useEffect(() => {
          if (!closing) return
          const timer = setTimeout(() => {
            if (getState().closing) setStore({ open: false, closing: false, activeKey: null })
          }, 300)
          return () => clearTimeout(timer)
        }, [closing])

        React.useEffect(() => {
          if (!open) return
          const onKey = (event) => { if (event.key === 'Escape') requestClose() }
          window.addEventListener('keydown', onKey)
          return () => window.removeEventListener('keydown', onKey)
        }, [open])

        React.useEffect(() => {
          if (!open || closing) return
          const port = document.querySelector('[data-conversation-scroll]')
          if (port === null) return
          let raf = 0
          const update = () => {
            raf = 0
            const top = port.getBoundingClientRect().top + 72
            let active = null
            const rows = port.querySelectorAll('[data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]')
            for (const row of rows) {
              if (row.getBoundingClientRect().bottom > top) { active = row.getAttribute('data-chat-anchor-key'); break }
            }
            if (active === null && rows.length > 0) active = rows[rows.length - 1].getAttribute('data-chat-anchor-key')
            if (active !== getState().activeKey) setStore({ activeKey: active })
          }
          const onScroll = () => { if (raf === 0) raf = window.requestAnimationFrame(update) }
          port.addEventListener('scroll', onScroll, { passive: true })
          update()
          return () => {
            port.removeEventListener('scroll', onScroll)
            if (raf !== 0) window.cancelAnimationFrame(raf)
          }
        }, [open, closing])

        if (!open && !closing) return null

        const questions = state.questions
        const tab = state.tab
        let sessionCount = 0
        if (Array.isArray(sessIds)) {
          for (const id of sessIds) {
            const summary = sessBy !== null && typeof sessBy === 'object' ? sessBy[id] : undefined
            if (summary === undefined) continue
            if (summary.origin === 'subagent' || summary.blank === true) continue
            sessionCount += 1
          }
        }
        void sessCurrent
        const count = tab === 'sessions' ? String(sessionCount) : String(questions.length)

        const head = React.createElement('div', { className: 'qnav-head' },
          React.createElement('div', { className: 'qnav-tabs' },
            React.createElement('button', {
              type: 'button',
              className: 'qnav-tab' + (tab === 'questions' ? ' qnav-tab-active' : ''),
              onClick: () => setStore({ tab: 'questions' }),
            }, '问题导航'),
            React.createElement('button', {
              type: 'button',
              className: 'qnav-tab' + (tab === 'sessions' ? ' qnav-tab-active' : ''),
              onClick: () => setStore({ tab: 'sessions' }),
            }, '会话管理')),
          React.createElement('span', { className: 'qnav-head-count' }, count),
          React.createElement('button', { type: 'button', className: 'qnav-close', 'aria-label': '关闭', onClick: requestClose },
            React.createElement('svg', { viewBox: '0 0 16 16', width: 12, height: 12, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', 'aria-hidden': true },
              React.createElement('path', { d: 'M3 3l10 10M13 3L3 13' }))),
        )

        const body = tab === 'sessions'
          ? React.createElement(SessionBody, { useSessions: props.useSessions, useWorkspaces: props.useWorkspaces, state: state })
          : React.createElement(QuestionBody, { questions: questions, activeKey: state.activeKey, openSeq: state.openSeq })

        return React.createElement('div', { className: 'qnav-backdrop', onClick: requestClose },
          React.createElement('section', {
            className: 'qnav-panel' + (closing ? ' qnav-closing' : ''),
            role: 'dialog',
            'aria-label': '会话工具箱',
            onClick: (event) => { event.stopPropagation() },
          },
            head,
            body,
            state.notice !== '' && React.createElement('div', { className: 'qnav-notice' }, state.notice),
          ),
        )
      }

      // ================= 注册插槽 =================
      ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register(
        { name: 'conversation.session.header.actions', id: 'session-toolbox', order: 40 },
        (props) => React.createElement(ToolboxButton, { useSession: props.useSession, sessionId: props.sessionId }),
      ))
      ctx.slots.inject('shell.overlay', () => ctx.slots.register(
        { name: 'shell.overlay', id: 'session-toolbox-panel', order: 0 },
        (props) => React.createElement(ToolboxPanel, { useSessions: props.useSessions, useWorkspaces: props.useWorkspaces }),
      ))
    }

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  }
});
