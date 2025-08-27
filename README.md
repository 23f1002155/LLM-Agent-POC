LLM Agent POC - Browser Proof of Concept
=======================================

What this is
------------
A minimal, hackable browser app demonstrating a reasoning loop for an LLM-powered agent.
It supports 3 tools (mocked/stubbed): Google Search (via proxy), AI Pipe proxy, and JS execution in a sandboxed iframe.

Files
-----
- index.html - main UI
- app.js - core agent logic and simple mock LLM
- config.js - place to put proxy endpoints or keys
- README.md - this file

How to use
----------
1. Download/unzip the project and open index.html in a modern browser.
2. Edit config.js to set window.AGENT_CONFIG values if you have proxy endpoints.
   - For real Google Search/AI Pipe functionality you will need server-side proxies to avoid exposing API keys and to handle CORS.
3. Use the model picker to choose 'Mock LLM' or 'OpenAI'. The OpenAI option in this POC will NOT call OpenAI directly from the browser for security reasons. Use a server-side proxy if you want the full function-calling behavior.
4. Try messages like:
   - "Search IBM"
   - "Call aipipe sentiment about cats"
   - "Run code console.log(2+2)"

Notes & security
----------------
- Do NOT hardcode real API keys into client-side files for production.
- The JS sandbox is intentionally restrictive (iframe with allow-scripts only) but still runs arbitrary JS in the page context; exercise caution.
- This is a starting POC: extend with a server proxy for OpenAI/function-calling if you want production use.
