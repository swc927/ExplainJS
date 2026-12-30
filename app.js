// ExplainJS by SWC
// Core idea: parse code into items, generate friendly explanations, show sources, and read aloud.
// We err on the side of clarity and link to MDN for deeper learning.

const els = {
  input: document.getElementById('codeInput'),
  loadSample: document.getElementById('loadSample'),
  clearAll: document.getElementById('clearAll'),
  analyse: document.getElementById('analyse'),
  preview: document.getElementById('preview'),
  runCode: document.getElementById('runCode'),
  resetPreview: document.getElementById('resetPreview'),
  langSelect: document.getElementById('langSelect'),
  explainView: document.getElementById('explainView'),
  sources: document.getElementById('sources'),
  prev: document.getElementById('prev'),
  next: document.getElementById('next'),
  speak: document.getElementById('speak'),
  progress: document.getElementById('progressBar')
};

const state = {
  steps: [],
  index: 0,
  voices: []
};

// Sample code that is safe to run in sandbox
const SAMPLE = `// A simple click counter
let count = 0;
const button = document.createElement('button');
button.textContent = 'Clicked 0 times';
button.addEventListener('click', function handle() {
  count = count + 1;
  button.textContent = 'Clicked ' + count + ' times';
});
document.body.appendChild(button);`;

// Trusted docs map with short definitions and MDN links
const DOCS = {
  'let': {desc:'Declares a block scoped local variable.', url:'https://developer.mozilla.org/docs/Web/JavaScript/Reference/Statements/let'},
  'const': {desc:'Declares a block scoped constant binding.', url:'https://developer.mozilla.org/docs/Web/JavaScript/Reference/Statements/const'},
  'function': {desc:'Creates a function with parameters and a body.', url:'https://developer.mozilla.org/docs/Web/JavaScript/Reference/Statements/function'},
  'addEventListener': {desc:'Registers a function to be called when an event fires.', url:'https://developer.mozilla.org/docs/Web/API/EventTarget/addEventListener'},
  'document.createElement': {desc:'Creates a new DOM element.', url:'https://developer.mozilla.org/docs/Web/API/Document/createElement'},
  'document.body.appendChild': {desc:'Adds a node to the end of the child nodes list of a parent node.', url:'https://developer.mozilla.org/docs/Web/API/Node/appendChild'},
  'textContent': {desc:'Sets or returns the text content of a node.', url:'https://developer.mozilla.org/docs/Web/API/Node/textContent'},
  'document': {desc:'Represents the page. Entry point to the DOM.', url:'https://developer.mozilla.org/docs/Web/API/Document'},
  'DOM': {desc:'Programming interface for web documents.', url:'https://developer.mozilla.org/docs/Web/API/Document_Object_Model'},
  'arrow function': {desc:'Concise function syntax.', url:'https://developer.mozilla.org/docs/Web/JavaScript/Reference/Functions/Arrow_functions'},
  'template literal': {desc:'String literal that allows embedded expressions.', url:'https://developer.mozilla.org/docs/Web/JavaScript/Reference/Template_literals'}
};

function detectLanguageFromText(txt){
  // very simple heuristic
  if(/[\u4e00-\u9fff]/.test(txt)) return 'zh';
  if(/[\u3040-\u30ff]/.test(txt)) return 'ja';
  if(/[\uac00-\ud7a3]/.test(txt)) return 'ko';
  return 'en';
}

function getPreferredVoice(lang){
  const fallback = speechSynthesis.getVoices();
  const all = fallback.length ? fallback : state.voices;
  // prefer Google voices in Chrome if present
  const exact = all.find(v => v.lang.toLowerCase().startsWith(lang) && v.name.includes('Google'));
  if (exact) return exact;
  const close = all.find(v => v.lang.toLowerCase().startsWith(lang));
  return close || all[0];
}

function speak(text){
  const selected = els.langSelect.value;
  const lang = selected === 'auto' ? detectLanguageFromText(text) : selected;
  const u = new SpeechSynthesisUtterance(text);
  const voice = getPreferredVoice(lang);
  if (voice){ u.voice = voice; u.lang = voice.lang; }
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

function resetPreview(){
  els.preview.srcdoc = '<!doctype html><html><head><meta charset=\"utf-8\"><style>body{font-family:system-ui;padding:12px} button{font-size:16px;padding:8px 12px}</style></head><body><p>Sandbox ready</p><script>console.log(\"sandbox started\")<\/script></body></html>';
}
resetPreview();

function runInSandbox(js){
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:system-ui;padding:12px}button{font-size:16px;padding:8px 12px}</style></head><body><div id="app"></div><script>try{${js}\n}catch(e){document.body.innerHTML='<pre style="color:red">'+e.toString()+'</pre>';}<\/script></body></html>`;
  els.preview.srcdoc = html.replace("<head>", `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'">`);
}

function tokenHints(line){
  const hints = [];
  const checks = [
    ['let','let'],
    ['const','const'],
    ['function','function'],
    ['=>','arrow function'],
    ['`','template literal'],
    ['addEventListener','addEventListener'],
    ['document.createElement','document.createElement'],
    ['appendChild','document.body.appendChild'],
    ['textContent','textContent'],
    ['document','document']
  ];
  for(const [needle, key] of checks){
    if(line.includes(needle) && DOCS[key]) hints.push(DOCS[key]);
  }
  return hints;
}

function explainLine(line, idx){
  const trimmed = line.trim();
  if(trimmed === ''){
    return {title:`Line ${idx + 1} is empty`, body:'Blank lines make code easier to read.', sources:[]};
  }
  // Simple patterns
  if(/^\/\//.test(trimmed)){
    return {title:`Line ${idx + 1} is a comment`, body:'Comments are ignored by the engine. They are for humans.', sources:[]};
  }
  if(/^let\s+/.test(trimmed)){
    return {title:`Declaring a variable with let`, body:'This creates a block scoped variable that can be reassigned.', sources:[DOCS['let']]};
  }
  if(/^const\s+/.test(trimmed)){
    return {title:`Declaring a constant with const`, body:'This creates a block scoped binding that cannot be reassigned.', sources:[DOCS['const']]};
  }
  if(/document\.createElement\(/.test(trimmed)){
    return {title:`Creating a DOM element`, body:'This builds a new element that does not yet appear on the page.', sources:[DOCS['document.createElement'], DOCS['DOM']]};
  }
  if(/addEventListener\(/.test(trimmed)){
    return {title:`Listening for an event`, body:'The handler runs each time the event fires.', sources:[DOCS['addEventListener']]};
  }
  if(/textContent/.test(trimmed)){
    return {title:`Setting textContent`, body:'You set the visible text of the node.', sources:[DOCS['textContent']]};
  }
  if(/appendChild\(/.test(trimmed)){
    return {title:`Adding an element to the page`, body:'This inserts the node into the document so users can see and interact with it.', sources:[DOCS['document.body.appendChild']]};
  }
  if(/function\s+\w+|\(.*\)\s*=>/.test(trimmed)){
    const hasArrow = /=>/.test(trimmed);
    return {title:`Defining a function`, body: hasArrow ? 'This line uses an arrow function which has concise syntax.' : 'This line defines a function with the function keyword.', sources:[hasArrow ? DOCS['arrow function'] : DOCS['function']]};
  }
  // Fallback with token hints
  const hints = tokenHints(trimmed);
  return {
    title: `Line ${idx + 1}`,
    body: 'Read the code then the hint cards below for key terms.',
    sources: hints
  };
}

function buildSteps(src){
  const lines = src.replace(/\r\n/g,'\n').split('\n');
  const steps = lines.map((line, idx) => {
    const info = explainLine(line, idx);
    return { idx, code: line, ...info };
  });
  return steps;
}

function renderStep(){
  if(state.steps.length === 0){
    els.explainView.innerHTML = '<p class="muted">Nothing to explain yet. Paste code then choose Analyse.</p>';
    els.sources.innerHTML = '';
    els.progress.style.width = '0%';
    return;
  }
  const s = state.steps[state.index];
  const items = state.steps.map(step => {
    const active = step.idx === s.idx ? 'active' : '';
    return `<div class="line ${active}">
      <code>${escapeHtml(step.code || '')}</code>
    </div>`;
  }).join('');

  els.explainView.innerHTML = `
    <div class="line active">
      <div style="flex:1">
        <code>${escapeHtml(s.code)}</code>
        <div class="explanation"><strong>${escapeHtml(s.title)}</strong><br>${escapeHtml(s.body)}</div>
      </div>
    </div>
    <div>${items}</div>
  `;

  els.sources.innerHTML = s.sources && s.sources.length
    ? '<div>Learn more:' + s.sources.map(src => ` <a href="${src.url}" target="_blank" rel="noopener">${src.url}</a>`).join('') + '</div>'
    : '';

  const pct = Math.round(((state.index + 1) / state.steps.length) * 100);
  els.progress.style.width = pct + '%';
}

function escapeHtml(str){
  return String(str)
    .replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
}

function analyse(){
  const code = els.input.value.trim();
  if(!code){
    els.explainView.innerHTML = '<p class="muted">Please paste some JavaScript first.</p>';
    return;
  }
  state.steps = buildSteps(code);
  state.index = 0;
  renderStep();
}

function next(){
  if(state.steps.length === 0) return;
  state.index = Math.min(state.steps.length - 1, state.index + 1);
  renderStep();
}
function prev(){
  if(state.steps.length === 0) return;
  state.index = Math.max(0, state.index - 1);
  renderStep();
}

function loadSample(){
  els.input.value = SAMPLE;
}
function clearAll(){
  els.input.value = '';
  state.steps = [];
  state.index = 0;
  renderStep();
  resetPreview();
}

function initVoices(){
  function handle(){
    state.voices = speechSynthesis.getVoices();
  }
  handle();
  window.speechSynthesis.onvoiceschanged = handle;
}

els.analyse.addEventListener('click', analyse);
els.next.addEventListener('click', next);
els.prev.addEventListener('click', prev);
els.speak.addEventListener('click', ()=>{
  const s = state.steps[state.index];
  if(s){
    speak(`${s.title}. ${s.body}`);
  }
});
els.loadSample.addEventListener('click', loadSample);
els.clearAll.addEventListener('click', clearAll);
els.runCode.addEventListener('click', ()=> runInSandbox(els.input.value));
els.resetPreview.addEventListener('click', resetPreview);
initVoices();
renderStep();
