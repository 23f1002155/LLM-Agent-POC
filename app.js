// Minimal LLM Agent POC (browser-only, mostly stubbed).
// It implements a reasoning loop and three tools: search, aipipe, js_exec (sandbox).

const chatEl = document.getElementById('chat');
const userInput = document.getElementById('userInput');
const sendBtn = document.getElementById('sendBtn');
const modelPicker = document.getElementById('modelPicker');
const apiKeyInput = document.getElementById('apiKey');
const clearBtn = document.getElementById('clearBtn');
const configView = document.getElementById('config-view');
const jsCode = document.getElementById('jsCode');
const runCodeBtn = document.getElementById('runCodeBtn');
const codeOutput = document.getElementById('code-output');
const alertPlaceholder = document.getElementById('alert-placeholder');

function showAlert(msg, type='warning') {
  alertPlaceholder.innerHTML = `<div class="alert alert-${type} alert-dismissible" role="alert">
    ${msg}<button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>`;
}

function appendMessage(text, who='agent', pre=false) {
  const wrap = document.createElement('div');
  wrap.className = who==='user' ? 'msg-user' : 'msg-agent';
  const b = document.createElement(pre ? 'pre' : 'div');
  b.className = 'bubble ' + (who==='user' ? 'bubble-user' : 'bubble-agent');
  b.textContent = text;
  wrap.appendChild(b);
  chatEl.appendChild(wrap);
  chatEl.scrollTop = chatEl.scrollHeight;
}

// Display config
function renderConfig() {
  configView.textContent = JSON.stringify(window.AGENT_CONFIG, null, 2);
}
renderConfig();

// Simple mock LLM that returns function calls in OpenAI function calling style.
// For demo purposes only.
async function mockLLM(messages) {
  const last = messages[messages.length-1];
  const userText = last.content || '';

  // Basic heuristics to decide tool calls
  if (/search\b/i.test(userText)) {
    const q = userText.replace(/.*search\s*/i, '').trim() || 'latest news';
    return {
      output: 'I will search for: ' + q,
      tool_calls: [{ name: 'search', args: { query: q } }]
    };
  }
  if (/aipipe\b/i.test(userText)) {
    const q = userText.replace(/.*aipipe\s*/i, '').trim() || 'demo';
    return {
      output: 'Calling AI Pipe for: ' + q,
      tool_calls: [{ name: 'aipipe', args: { pipeline: 'demo', input: q } }]
    };
  }
  if (/run code|execute code|js exec/i.test(userText)) {
    const code = userText.replace(/.*code\s*/i, '').trim() || "console.log('hello')";
    return {
      output: 'Executing JS code in sandbox',
      tool_calls: [{ name: 'js_exec', args: { code } }]
    };
  }

  // default: simple reply
  return { output: "Agent (mock): I heard: " + userText, tool_calls: [] };
}

// If OpenAI is selected, call the OpenAI API with function declarations (if API key provided)
// Note: This demo does not implement full OpenAI calls; it shows how you'd structure them.
async function openaiLLM(messages) {
  const key = apiKeyInput.value || window.AGENT_CONFIG.OPENAI_API_KEY;
  if (!key) {
    showAlert('OpenAI API key missing. Using mock LLM instead.', 'warning');
    return mockLLM(messages);
  }
  // In a real app you would call your server-side proxy to avoid exposing the key.
  // For security, we avoid calling OpenAI directly from browser in this POC.
  showAlert('OpenAI direct calls are disabled in this browser POC. Use a proxy.', 'danger');
  return mockLLM(messages);
}

// Handle tool calls
async function handleToolCall(tc) {
  try {
    if (tc.name === 'search') {
      // Try proxy first, else return mock data
      const proxy = window.AGENT_CONFIG.GOOGLE_SEARCH_PROXY;
      if (proxy) {
        const url = proxy + encodeURIComponent(tc.args.query);
        const r = await fetch(url);
        if (!r.ok) throw new Error('Search proxy error: ' + r.status);
        const json = await r.json();
        return { name: 'search', result: json };
      } else {
        // Mock response
        return { name: 'search', result: { snippets: [ { title: 'Mock result for ' + tc.args.query, snippet: 'This is a mock snippet.' } ] } };
      }
    } else if (tc.name === 'aipipe') {
      const proxy = window.AGENT_CONFIG.AIPIPE_PROXY;
      if (proxy) {
        const r = await fetch(proxy, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(tc.args) });
        if (!r.ok) throw new Error('AI Pipe proxy error: ' + r.status);
        const json = await r.json();
        return { name: 'aipipe', result: json };
      } else {
        return { name: 'aipipe', result: { output: 'Mock AI Pipe processed: ' + (tc.args.input||'') } };
      }
    } else if (tc.name === 'js_exec') {
      // Run code in sandboxed iframe
      const output = await runInSandbox(tc.args.code || '');
      return { name: 'js_exec', result: { output } };
    } else {
      throw new Error('Unknown tool: ' + tc.name);
    }
  } catch (e) {
    return { name: tc.name, error: String(e) };
  }
}

// Simple sandbox using iframe messaging
function runInSandbox(code) {
  return new Promise((resolve) => {
    // create iframe
    const iframe = document.createElement('iframe');
    iframe.sandbox = 'allow-scripts'; // no allow-same-origin, no network access
    iframe.style.display = 'none';
    document.body.appendChild(iframe);

    const listener = (ev) => {
      if (ev.source !== iframe.contentWindow) return;
      window.removeEventListener('message', listener);
      document.body.removeChild(iframe);
      resolve(ev.data && ev.data.result ? ev.data.result : 'No output');
    };
    window.addEventListener('message', listener);

    const wrapped = `
      (function(){
        try{
          var console = { logs: [] };
          console.log = function(){ console.logs.push(Array.from(arguments).join(' ')); };
          var result;
          try { result = (function(){ ${code} })(); } catch(e){ console.logs.push('Runtime Error: '+e); }
          parent.postMessage({ result: console.logs.join('\n')||String(result||'') }, '*');
        } catch(e) {
          parent.postMessage({ result: 'Sandbox error: ' + e }, '*');
        }
      })();
    `;

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write('<script>' + wrapped + '<\/script>');
    doc.close();
  });
}

// The main loop: messages is an array of {role:'user'|'agent', content }
let messages = [];

async function agentLoopOnce(userText) {
  // push user message
  messages.push({ role:'user', content: userText });
  appendMessage(userText, 'user');
  // choose LLM
  const model = modelPicker.value;
  const llm = model === 'openai' ? openaiLLM : mockLLM;
  const { output, tool_calls } = await llm(messages);
  if (output) {
    appendMessage(output, 'agent');
    messages.push({ role:'assistant', content: output });
  }
  if (tool_calls && tool_calls.length) {
    // execute tool calls sequentially
    for (const tc of tool_calls) {
      appendMessage('Tool call: ' + tc.name + ' ' + JSON.stringify(tc.args || {}), 'agent');
      const res = await handleToolCall(tc);
      if (res.error) {
        appendMessage('Tool error: ' + res.error, 'agent');
      } else {
        appendMessage('Tool result: ' + JSON.stringify(res.result), 'agent');
      }
      // add tool result to messages so LLM can see it
      messages.push({ role:'tool', name: tc.name, content: JSON.stringify(res.result) });
    }
  }
  // loop ends; next user input will continue
}

// UI handlers
sendBtn.addEventListener('click', () => {
  const txt = userInput.value.trim();
  if (!txt) return;
  agentLoopOnce(txt);
  userInput.value = '';
});

userInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); sendBtn.click(); }
});

clearBtn.addEventListener('click', () => {
  messages = [];
  chatEl.innerHTML = '';
  showAlert('Chat cleared', 'info');
});

runCodeBtn.addEventListener('click', async () => {
  const code = jsCode.value;
  appendMessage('Running code...', 'agent');
  try {
    const r = await handleToolCall({ name:'js_exec', args:{ code } });
    appendMessage('Sandbox output:\n' + (r.result && r.result.output || r.error || ''), 'agent');
    codeOutput.textContent = r.result && r.result.output || r.error || '';
  } catch (e) {
    showAlert('Sandbox failed: ' + e, 'danger');
  }
});
