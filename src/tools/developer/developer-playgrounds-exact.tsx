import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Play, RotateCcw, Trash2 } from 'lucide-react';
import { Button, Checkbox, cn, CodeEditor, Tabs, ToolActions, useDebounced, useToolStatus } from '../shared/kit';


type CodeState = { html: string; css: string; js: string };
const EXAMPLE: CodeState = {
  html: '<main class="card">\n  <h1>Hello, playground</h1>\n  <p>Edit HTML, CSS and JavaScript, the preview updates as you type.</p>\n  <button id="btn">Click me</button>\n  <p id="out"></p>\n</main>',
  css: 'body {\n  font-family: system-ui, sans-serif;\n  background: #f4f0e8;\n  padding: 32px;\n}\n.card {\n  background: #fff;\n  border: 2px solid #111;\n  box-shadow: 6px 6px 0 #111;\n  padding: 24px;\n  max-width: 420px;\n}\nbutton {\n  font: inherit;\n  font-weight: 700;\n  padding: 8px 16px;\n  border: 2px solid #111;\n  background: #ffd84d;\n  cursor: pointer;\n}',
  js: 'let n = 0;\ndocument.getElementById("btn").addEventListener("click", () => {\n  n++;\n  document.getElementById("out").textContent = `Clicked ${n} time${n === 1 ? "" : "s"}`;\n  console.log("clicks:", n);\n});',
};
function buildSrc(c: CodeState) {
  const js = c.js.replace(/<\/script/gi, '<\\/script');
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:"><meta name="viewport" content="width=device-width,initial-scale=1"><script>(function(){var send=function(t,a){try{parent.postMessage({__playground:1,type:t,args:a.map(function(x){try{return typeof x==="object"?JSON.stringify(x):String(x)}catch(e){return String(x)}})},"*")}catch(e){}};["log","info","warn","error"].forEach(function(k){var o=console[k];console[k]=function(){send(k,[].slice.call(arguments));o.apply(console,arguments)}});addEventListener("error",function(e){send("error",[e.message+" (line "+e.lineno+")"])});addEventListener("unhandledrejection",function(e){send("error",["Unhandled promise rejection: "+(e.reason&&e.reason.message||e.reason)])});})();</script><style>${c.css.replace(/<\/style/gi, '<\\/style')}</style></head><body>${c.html}<script>${js}</script></body></html>`;
}
const DRAFT_KEY = 'draft:code-playground';
async function loadDraft(): Promise<CodeState | null> {
  try { const raw = localStorage.getItem(DRAFT_KEY); return raw ? JSON.parse(raw) as CodeState : null; } catch { return null; }
}
async function saveDraft(code: CodeState) {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(code)); } catch {}
}

function Playground({ focus }: { focus: 'html' | 'css' | 'js' }) {
  const [code, setCode] = useState<CodeState>(EXAMPLE);
  const [tab, setTab] = useState<'html' | 'css' | 'js'>(focus);
  const [autoRun, setAutoRun] = useState(true);
  const [srcDoc, setSrcDoc] = useState(() => buildSrc(EXAMPLE));
  const [consoleLines, setConsoleLines] = useState<Array<{ type: string; text: string }>>([]);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const debounced = useDebounced(code, 450);
  const [ready, setReady] = useState(false);

  useEffect(() => { void loadDraft().then((d) => { if (d) { setCode(d); setSrcDoc(buildSrc(d)); } setReady(true); }); }, []);
  useEffect(() => {
    if (!ready) return;
    void saveDraft(debounced);
    if (autoRun) { setConsoleLines([]); setSrcDoc(buildSrc(debounced)); }
  }, [debounced, autoRun, ready]);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== iframeRef.current?.contentWindow || !e.data?.__playground) return;
      setConsoleLines((prev) => [...prev, { type: String(e.data.type), text: e.data.args.join(' ') }].slice(-200));
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const errors = consoleLines.filter((l) => l.type === 'error').length;
  useToolStatus(errors ? { text: `${errors} error${errors === 1 ? '' : 's'} in the console`, tone: 'error' } : 'Preview runs in a sandbox with no network or storage access');

  return (
    <div className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-3 p-3 lg:grid-cols-2 lg:grid-rows-1">
      <ToolActions>
        <Checkbox label="Auto-run" checked={autoRun} onChange={setAutoRun} />
        <Button variant="ghost" icon={RotateCcw} onClick={() => { if (confirm('Reset to the example? Your code will be replaced.')) { setCode(EXAMPLE); setSrcDoc(buildSrc(EXAMPLE)); } }}>Reset</Button>
        <Button variant="primary" icon={Play} onClick={() => { setConsoleLines([]); setSrcDoc(buildSrc(code) + `<!-- ${Date.now()} -->`); }}>Run</Button>
      </ToolActions>
      <section className="card flex min-h-0 flex-col overflow-hidden p-0">
        <div className="border-b border-[var(--edge)] px-2 pt-1">
          <Tabs noBorder label="Editor" value={tab} onChange={(v) => setTab(v as 'html' | 'css' | 'js')} items={[{ value: 'html', label: 'HTML' }, { value: 'css', label: 'CSS' }, { value: 'js', label: 'JavaScript' }]} />
        </div>
        <CodeEditor value={code[tab]} onChange={(v) => setCode({ ...code, [tab]: v })} label={`${tab.toUpperCase()} code`} className="min-h-0 flex-1" />
      </section>
      <div className="flex min-h-0 flex-col gap-3">
        <section className="card flex min-h-0 flex-[2] flex-col overflow-hidden p-0">
          <p className="label border-b border-[var(--edge)] px-3 py-2">Preview</p>
          <iframe ref={iframeRef} title="Playground preview" sandbox="allow-scripts allow-modals" srcDoc={srcDoc} className="min-h-0 w-full flex-1 bg-white" />
        </section>
        <section className="card flex min-h-[120px] flex-1 flex-col overflow-hidden p-0" aria-label="Console">
          <div className="flex items-center border-b border-[var(--edge)] px-3 py-1.5">
            <span className="label">Console</span>
            <Button size="toolbar" variant="ghost" icon={Trash2} className="ml-auto" onClick={() => setConsoleLines([])}>Clear</Button>
          </div>
          <ol className="min-h-0 flex-1 overflow-auto p-2 font-mono text-[12px]" aria-live="polite">
            {consoleLines.length === 0 && <li className="text-secondary">console.log output appears here</li>}
            {consoleLines.map((l, i) => (
              <li key={i} className={cn('border-b border-[var(--line-soft)] py-0.5 break-all whitespace-pre-wrap', l.type === 'error' && 'text-danger', l.type === 'warn' && 'font-bold')}>
                {l.type !== 'log' && <b className="mr-1 uppercase">{l.type}</b>}{l.text}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

export const developerPlaygroundsExact: Record<string, ComponentType> = {
  'html-playground': () => <Playground focus="html" />,
  'css-playground': () => <Playground focus="css" />,
  'javascript-playground': () => <Playground focus="js" />,
};
