/**
 * The front door for asking: a single box, a mind behind it, an answer with a source.
 *
 * This is the everyday-use surface. It is deliberately taller and calmer than the chat —
 * one question, one answer, one follow-up at a time — and it hands anything worth building
 * over to the Expander rather than trying to be both things at once.
 *
 * @module @deepseek-ai/dsh-hosted-signin/ask-page
 */

/** Questions worth showing as the rotating placeholder. */
const PROMPTS: readonly string[] = [
  'how long does cooked rice keep in the fridge?',
  'what does a barometer actually measure?',
  'best way to store fresh ginger?',
  'why does the moon look bigger near the horizon?',
  'what should I cook with half a cabbage?',
  'how do I stop a wooden board from warping?',
  'what is the difference between baking soda and powder?',
  'how much water does a person need a day, honestly?',
]

/**
 * The ask page.
 * @param signedIn - whether the caller may spend the mind's answers.
 * @returns a complete HTML document.
 */
export function askPageHtml(signedIn: boolean): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Ask Massai</title>
<link rel="icon" type="image/svg+xml" href="/massai-crest.svg">
<link rel="search" type="application/opensearchdescription+xml" title="Massai" href="/opensearch.xml">
<meta name="description" content="Ask Massai one thing and get a short answer with the source it used.">
<style>
  *{box-sizing:border-box}
  :root{--ink:#EDE7DA;--dim:#9c9180;--faint:#6f6553;--line:#2a241d;--amber:#ffd9a8}
  html,body{margin:0;min-height:100%;background:#0b0a09;color:var(--ink);
    font:16px/1.6 ui-sans-serif,system-ui,-apple-system,sans-serif;
    background-image:radial-gradient(50rem 34rem at 50% -12%,rgba(193,68,14,.16),transparent 72%)}
  main{max-width:38rem;margin:0 auto;padding:2.2rem 1.1rem calc(3rem + env(safe-area-inset-bottom))}
  .brand{display:flex;align-items:center;gap:.5rem;font-size:.68rem;letter-spacing:.3em;color:#c9b389}
  .brand img{width:20px;height:20px}
  h1{font-size:1.5rem;line-height:1.25;margin:1.5rem 0 .3rem;letter-spacing:-.01em}
  .lede{color:var(--dim);margin:0 0 1.3rem;max-width:30rem}
  form{display:flex;gap:.5rem;align-items:stretch}
  input[type=text]{flex:1;min-width:0;background:#12100e;border:1px solid var(--line);border-radius:12px;
    color:var(--ink);padding:.85rem .9rem;font:inherit;font-size:1rem}
  input[type=text]:focus{outline:none;border-color:#8a5f2c}
  button{font:inherit;cursor:pointer;border-radius:12px;padding:.8rem 1rem;border:1px solid #3a3128;
    background:#181512;color:var(--ink)}
  button.primary{background:linear-gradient(180deg,#c1440e,#96330a);border-color:#c1440e;color:#fff;font-weight:600}
  button.ghost{background:transparent}
  button:disabled{opacity:.45;cursor:not-allowed}
  .row{display:flex;gap:.45rem;flex-wrap:wrap;margin-top:.6rem}
  .hint{font-size:.78rem;color:var(--faint);margin:.7rem 0 0;min-height:1.2em}
  .thread{margin:1.6rem 0 0;display:grid;gap:1rem}
  .turn{border-top:1px solid var(--line);padding-top:.9rem}
  .q{color:var(--dim);font-size:.92rem;margin:0 0 .45rem;letter-spacing:.01em}
  .a{margin:0;font-size:1.02rem;line-height:1.6;color:#f3ecdf}
  .src{margin:.5rem 0 0;font-size:.76rem;color:var(--faint)}
  .src a{color:#c9b389}
  .fail{color:#e8b8a6}
  .foot{margin-top:2rem;font-size:.76rem;color:var(--faint);line-height:1.7}
  .foot a{color:#9c9180}
  .spin{display:inline-block;width:.8em;height:.8em;border:1.5px solid #8a7c62;border-top-color:transparent;
    border-radius:50%;animation:spin .8s linear infinite;vertical-align:-.05em;margin-right:.4rem}
  @keyframes spin{to{transform:rotate(360deg)}}
  .signin{border:1px solid #5a3a12;background:#1d1710;border-radius:12px;padding:.9rem 1rem;margin:1.2rem 0 0}
  .signin a{color:#ffd9a8}
</style></head><body><main>
<div class="brand"><img src="/massai-crest.svg" alt=""><span>MASSAI</span></div>
<h1>Ask it one thing.</h1>
<p class="lede">A short answer, in the mind's own voice, and the source it used. If the answer is worth
building, it hands you to the Expander — this page is for questions, not projects.</p>

${signedIn ? '' : `<div class="signin"><b>Anyone can ask.</b> As a guest that is eight questions a day,
twenty seconds apart, answered briefly. <a href="/access">Sign in</a> for sixty a day, longer answers and a
thread that is kept.</div>`}
<p class="foot" style="margin:.2rem 0 0">It remembers the last twelve exchanges while this tab is open.
Leave for half an hour and it forgets them. <b>Start over</b> forgets them now.</p>

<form id="askForm">
  <input id="q" type="text" autocomplete="off" placeholder="${PROMPTS[0]}">
  <button id="send" class="primary" type="submit">Ask</button>
</form>
<div class="row">
  <button id="listen" class="ghost" type="button">Speak it</button>
  <button id="aloud" class="ghost" type="button" aria-pressed="false">Read answers aloud</button>
  <a href="/expand"><button class="ghost" type="button">Make something instead →</button></a>
  <button id="fresh" class="ghost" type="button">Start over</button>
  <button id="save" class="ghost" type="button">Save this</button>
  <label class="ghost" for="attach" style="cursor:pointer">Attach a text file</label>
  <input id="attach" type="file" accept=".txt,.md,.json,.csv,.log,text/plain" style="display:none">
</div>
<p class="hint" id="hint"></p>
<div class="thread" id="thread"></div>
<p class="foot">Answers are model output with one public reference consulted first, so they can be wrong —
check the source on anything that matters. Costs the operator about six hundredths of a cent a question.
<a href="/limits">Every limit, printed →</a></p>
</main>
<script>
(() => {
  const PROMPTS = ${JSON.stringify(PROMPTS)}
  const signedIn = ${signedIn ? 'true' : 'false'}
  const $ = (id) => document.getElementById(id)
  const thread = $('thread')
  const input = $('q')
  const hint = $('hint')
  let aloud = false
  // The working memory: twelve exchanges (twenty-four messages). It lives in sessionStorage,
  // so closing the tab forgets it, and it expires on its own after half an hour of quiet.
  const STORE = 'massai_ask_thread'
  const MAX_MESSAGES = 24
  const EXPIRE_MS = 30 * 60 * 1000
  const conversation = []
  /** Whether the oldest exchange has already been replaced this visit. */
  let warned = false
  /** A text file the person attached: sent as context with the next question only. */
  let attached = null

  const attachInput = document.getElementById('attach')
  if (attachInput !== null) {
    attachInput.addEventListener('change', () => {
      const file = attachInput.files?.[0]
      if (file === undefined) return
      const reader = new FileReader()
      reader.onload = () => {
        const text = String(reader.result ?? '').slice(0, 8000)
        attached = { name: file.name, text }
        hint.textContent = 'attached: ' + file.name + ' (' + text.length + ' characters). ask about it.'
        attachInput.value = ''
      }
      reader.onerror = () => { hint.textContent = 'that file could not be read. plain text only.' }
      reader.readAsText(file)
    })
  }

  const saveThread = () => {
    try { sessionStorage.setItem(STORE, JSON.stringify({ at: Date.now(), turns: conversation })) } catch (error) { void error }
  }

  const renderTurn = (question, answer, source) => {
    const turn = document.createElement('div')
    turn.className = 'turn'
    turn.innerHTML = '<p class="q">' + escapeHtml(question) + '</p>'
      + '<p class="a">' + escapeHtml(answer) + '</p>'
    if (source !== null && source !== undefined) {
      const line = document.createElement('p')
      line.className = 'src'
      line.innerHTML = 'source: <a href="' + escapeHtml(source.url) + '" target="_blank" rel="noreferrer">'
        + escapeHtml(source.title) + '</a>'
      turn.append(line)
    }
    thread.prepend(turn)
  }

  // Restore the thread if it is this visit's and not stale; otherwise start clean.
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE) ?? 'null')
    if (saved !== null && typeof saved.at === 'number' && Date.now() - saved.at < EXPIRE_MS) {
      const turns = Array.isArray(saved.turns) ? saved.turns : []
      for (let index = 0; index + 1 < turns.length; index += 2) {
        if (turns[index]?.role === 'user' && turns[index + 1]?.role === 'assistant') {
          renderTurn(String(turns[index].text), String(turns[index + 1].text), null)
          conversation.push({ role: 'user', text: String(turns[index].text) })
          conversation.push({ role: 'assistant', text: String(turns[index + 1].text) })
        }
      }
      if (conversation.length > 0) hint.textContent = 'we were talking. carry on.'
    } else {
      sessionStorage.removeItem(STORE)
    }
  } catch (error) { void error }

  // The placeholder rotates, so the page suggests rather than waits.
  let promptIndex = 0
  setInterval(() => {
    if (input.value.trim() !== '') return
    promptIndex = (promptIndex + 1) % PROMPTS.length
    input.placeholder = PROMPTS[promptIndex]
  }, 5200)

  const say = (text) => {
    if (!aloud) return
    try {
      const synth = window.speechSynthesis
      if (synth === null || synth === undefined) return
      synth.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.rate = 0.95
      utterance.pitch = 0.9
      utterance.volume = 0.8
      synth.speak(utterance)
    } catch (error) { void error }
  }

  function escapeHtml(text) { return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') }

  const addTurn = (question) => {
    const turn = document.createElement('div')
    turn.className = 'turn'
    turn.innerHTML = '<p class="q">' + escapeHtml(question) + '</p>'
      + '<p class="a"><span class="spin"></span>thinking…</p>'
    thread.prepend(turn)
    return turn
  }

  const fill = (turn, answer, source) => {
    const body = turn.querySelector('.a')
    body.textContent = answer
    if (source !== null) {
      const line = document.createElement('p')
      line.className = 'src'
      line.innerHTML = 'source: <a href="' + escapeHtml(source.url) + '" target="_blank" rel="noreferrer">'
        + escapeHtml(source.title) + '</a>'
      turn.append(line)
    }
    say(answer)
    try {
      const host = window.MassaiHost
      if (host !== undefined && host !== null && typeof host.speak === 'function') host.speak(answer)
    } catch (error) { void error }
  }

  const fail = (turn, message) => {
    const body = turn.querySelector('.a')
    body.classList.add('fail')
    body.textContent = message
  }

  // Navigation by voice, the same vocabulary the mind uses: ask for a page and it opens.
  const NAV = [
    [/sign me up|sign up|create an account|new account/i, '/keys'],
    [/add my (own )?(api|key)|bring my own key|api key|own key/i, '/keys'],
    [/sign in|log in|my account/i, '/keys'],
    [/personali[sz]e|essentials|make it mine/i, '/onboarding'],
    [/security|my secret|my words|my questions/i, '/security'],
    [/install|get the app|download the app|replace my assistant/i, '/install'],
    [/providers?|what models/i, '/providers'],
    [/rates|prices|what it costs/i, '/rates'],
    [/the guide|how do i use|instructions/i, '/guide'],
    [/(the )?map|everywhere|all the pages/i, '/map'],
    [/feedback|leave a note/i, '/feedback'],
    [/limits|the rules/i, '/limits'],
    [/the shelf|starters|examples/i, '/starters'],
    [/expand|new project|build something/i, '/expand'],
    [/the mind|mind page|home/i, '/mind'],
  ]

  const ask = async (question) => {
    if (question === '') return
    const nav = NAV.find(entry => entry[0].test(question))
    if (nav !== undefined) {
      const target = nav[1]
      hint.textContent = 'opening ' + target + '…'
      location.href = target
      return
    }
    input.value = ''
    hint.textContent = ''
    const turn = addTurn(question)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 25000)
    try {
      // A key saved at /keys rides with the question: the same browser keys the mind uses.
      const ownKeys = (() => { try { return JSON.parse(localStorage.getItem('massai_keys') || '{}') || {} } catch { return {} } })()
      const keyHeaders = { 'content-type': 'application/json' }
      const chosenProvider = typeof ownKeys.provider === 'string' ? ownKeys.provider : ''
      const chosenKey = chosenProvider === '' ? '' : String(ownKeys[chosenProvider] ?? '')
      if (chosenProvider !== '' && chosenKey.length >= 8) {
        keyHeaders['x-llm-provider'] = chosenProvider
        keyHeaders['x-llm-key'] = chosenKey
      }
      const response = await fetch('/api/mind/ask', {
        method: 'POST',
        headers: keyHeaders,
        body: JSON.stringify({
          text: question, style: 'balanced', lookup: true,
          ...(attached === null ? {} : { context: 'Attached file ' + attached.name + ':\\n' + attached.text.slice(0, 1800) }),
          history: conversation.slice(-MAX_MESSAGES).map(turn => ({ role: turn.role, text: turn.text })),
        }),
        signal: controller.signal,
      })
      if (response.status === 401 || response.status === 403) {
        fail(turn, 'that is the end of the guest allowance for today. sign in at /access for more.')
        return
      }
      const body = await response.json()
      if (body !== null && body.ok === true && typeof body.answer === 'string') {
        if (attached !== null) hint.textContent = 'answered from ' + attached.name + '.'
        attached = null
        fill(turn, body.answer, body.source ?? null)
        conversation.push({ role: 'user', text: question })
        conversation.push({ role: 'assistant', text: body.answer })
        if (conversation.length > MAX_MESSAGES) {
          conversation.splice(0, conversation.length - MAX_MESSAGES)
          if (!warned) {
            warned = true
            const note = document.createElement('div')
            note.className = 'turn'
            note.innerHTML = '<p class="q">memory</p><p class="a" style="color:#8a7c62;font-size:.9rem">'
              + 'the earliest exchanges have scrolled out of my memory — i keep the last twelve. '
              + 'start over if you want a clean page.</p>'
            thread.prepend(note)
          }
        }
        saveThread()
        return
      }
      fail(turn, body !== null && typeof body.say === 'string' ? body.say : 'the line went quiet. try again.')
    } catch (error) {
      fail(turn, error instanceof Error && error.name === 'AbortError'
        ? 'that took too long. ask me again.'
        : 'the line went quiet. try again.')
    } finally {
      clearTimeout(timer)
    }
  }

  $('askForm').addEventListener('submit', (event) => {
    event.preventDefault()
    void ask(input.value.trim())
  })

  // The assistant path: an installed host can load /ask?assist=1 and hand a heard
  // question straight in, then read the answer itself. On the web this is inert.
  window.massai = {
    ask: (text) => { if (typeof text === 'string' && text.trim() !== '') void ask(text.trim()) },
    focus: () => { input.focus() },
  }
  const params = new URLSearchParams(location.search)
  if (params.get('q') !== null && params.get('q') !== '') void ask(String(params.get('q')))
  if (params.get('assist') === '1') {
    hint.textContent = 'listening…'
    input.focus()
    $('listen').click()
  }
  // Saving a conversation gives it a name, so it can be kept or carried into the builder.
  $('save').addEventListener('click', async () => {
    if (conversation.length === 0) { hint.textContent = 'nothing to save yet — ask something first.'; return }
    const suggested = 'conversation ' + new Date().toLocaleDateString()
    const name = window.prompt('what should this conversation be called?', suggested)
    if (name === null || name.trim() === '') return
    hint.textContent = 'saving…'
    try {
      const response = await fetch('/api/mind/context', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), turns: conversation }),
      })
      const body = await response.json()
      if (body !== null && body.ok === true) {
        const note = document.createElement('div')
        note.className = 'turn'
        note.innerHTML = '<p class="q">saved</p><p class="a" style="color:#8a7c62;font-size:.92rem">'
          + 'kept as <b>' + escapeHtml(String(body.name)) + '</b> (' + body.turns + ' turns). '
          + '<a href="/expand?ctx=' + encodeURIComponent(String(body.id)) + '">take it to the builder →</a>'
          + '</p>'
        thread.prepend(note)
        hint.textContent = 'saved. you can carry it to the builder any time.'
        return
      }
      hint.textContent = 'that could not be saved just now.'
    } catch (error) {
      hint.textContent = 'that could not be saved just now.'
    }
  })

  $('fresh').addEventListener('click', () => {
    conversation.length = 0
    warned = false
    thread.innerHTML = ''
    try { sessionStorage.removeItem(STORE) } catch (error) { void error }
    hint.textContent = 'a fresh page. ask anything.'
    input.value = ''
    input.focus()
  })
  $('aloud').addEventListener('click', () => {
    aloud = !aloud
    $('aloud').setAttribute('aria-pressed', aloud ? 'true' : 'false')
    hint.textContent = aloud ? 'answers will be read aloud' : ''
    if (!aloud) { try { window.speechSynthesis?.cancel() } catch (error) { void error } }
  })
  $('listen').addEventListener('click', () => {
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition
    if (typeof Ctor !== 'function') { hint.textContent = 'this browser has no ears. type instead.'; return }
    try {
      const recognition = new Ctor()
      recognition.lang = navigator.language || 'en-US'
      recognition.interimResults = false
      recognition.maxAlternatives = 1
      hint.textContent = 'listening…'
      recognition.onresult = (event) => {
        const heard = event.results?.[0]?.[0]?.transcript ?? ''
        hint.textContent = ''
        if (heard !== '') void ask(heard)
      }
      recognition.onerror = () => { hint.textContent = 'i did not catch that.' }
      recognition.start()
    } catch (error) { hint.textContent = 'this browser will not let me listen.'; void error }
  })
})()
</script>
</body></html>`
}
