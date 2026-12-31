import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/**
 * Windows keeps a folder busy for a moment after a child that used it exits, longer when tests run in parallel.
 * @param {string} dir
 */
export function removeDir(dir) {
  for (let tries = 0; ; tries++) {
    try {
      rmSync(dir, { recursive: true, force: true });
      return;
    } catch (error) {
      const code = /** @type {NodeJS.ErrnoException} */ (error).code ?? "";
      if (tries === 50 || !["EBUSY", "EPERM", "ENOTEMPTY"].includes(code)) {
        throw error;
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
}

export const client = fileURLToPath(new URL("../scripts/acp-panel-client.mjs", import.meta.url));
export const fake = `
import readline from 'node:readline';
import fs from 'node:fs';
import {execFileSync,spawn} from 'node:child_process';
const cfg=JSON.parse(process.env.FAKE_CONFIG);let options=[{id:'model',currentValue:'default',options:[{value:'chosen'}]},{id:cfg.effortId||'effort',currentValue:'medium',options:[{value:'high'}]},{id:'mode',currentValue:cfg.modeStart||'write',options:cfg.grouped?[{group:'sandbox-modes',name:'Sandbox Modes',options:(cfg.modes||['read-only']).map(value=>({value}))},{group:'permission-profiles',name:'Permission Profiles',options:(cfg.profiles||['profile-a']).map(value=>({value}))}]:(cfg.modes||['read-only']).map(value=>({value}))}];
const launch={pid:process.pid,startCwd:process.cwd(),pathValue:process.env.PATH??null,pathEntries:(process.env.PATH&&fs.existsSync(process.env.PATH)&&fs.statSync(process.env.PATH).isDirectory())?fs.readdirSync(process.env.PATH):null,argv:process.argv.slice(2),env:Object.keys(process.env),codexPath:process.env.CODEX_PATH??null,realCodex:process.env.CODEX_NO_WEB_REAL??null,codexConfig:process.env.CODEX_CONFIG??null};
const argAt=process.argv.indexOf('--config');
if(argAt>=0){const file=process.argv[argAt+1];launch.devin={file,config:JSON.parse(fs.readFileSync(file,'utf8')),fileMode:fs.statSync(file).mode&0o777,dirMode:fs.statSync(file.slice(0,Math.max(file.lastIndexOf('/'),file.lastIndexOf('\\\\')))).mode&0o777};}
if(launch.codexPath&&fs.existsSync(launch.codexPath)&&launch.codexPath.endsWith('codex-no-web'))launch.wrapper=fs.readFileSync(launch.codexPath,'utf8');
launch.xdg=process.env.XDG_CONFIG_HOME??null;if(launch.xdg&&fs.existsSync(launch.xdg))launch.xdgSeat={mode:fs.statSync(launch.xdg).mode&0o777,entries:fs.readdirSync(launch.xdg)};\nconst gAt=process.argv.indexOf('--gemini-dir');\nif(gAt>=0){const g=process.argv[gAt+1],t=g+'/antigravity-cli/antigravity-oauth-token';launch.gemini={dir:g,dirMode:fs.statSync(g).mode&0o777,subMode:fs.statSync(g+'/antigravity-cli').mode&0o777,tokenMode:fs.statSync(t).mode&0o777,token:fs.readFileSync(t,'utf8'),entries:fs.readdirSync(g),subEntries:fs.readdirSync(g+'/antigravity-cli'),at:gAt};}\nfs.writeFileSync(process.env.FAKE_LOG+'.launch',JSON.stringify(launch));
if(cfg.stderrLine)process.stderr.write(cfg.stderrLine+'\\n');
if(cfg.ignoreTerm)process.on('SIGTERM',()=>{});
if(cfg.linger)setInterval(()=>{},1000);
if(cfg.errorOnTerm)process.on('SIGTERM',()=>{process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:cfg.promptId,error:{code:-32800,message:'cancelled'}})+'\\n');setTimeout(()=>process.exit(0),300);});
if(cfg.helperHolds)spawn('sleep',['6'],{stdio:['ignore','inherit','inherit'],detached:true}).unref();
if(cfg.modelValues) options[0].options=cfg.modelValues.map(value=>({value}));
if(cfg.noMode) options=options.filter(o=>o.id!=='mode');
if(cfg.noEffort) options=options.filter(o=>!o.id.includes('effort'));
if(cfg.unsupported) options[0].options=[];
const send=m=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...m})+'\\n');
const log=m=>fs.appendFileSync(process.env.FAKE_LOG,JSON.stringify(m)+'\\n');
let next=1000,promptTurn=0;const waiting=new Map();
const ask=(method,params)=>new Promise(resolve=>{const id=next++;waiting.set(id,resolve);send({id,method,params});});
readline.createInterface({input:process.stdin}).on('line',async line=>{
 const m=JSON.parse(line);log(m);
 if(cfg.deaf)return;
 if(m.method==='session/cancel'&&cfg.honorCancel&&cfg.promptId)return send({id:cfg.promptId,result:{stopReason:'cancelled',...(cfg.usage!==undefined?{usage:cfg.usage}:{})}});
 if(!m.method){waiting.get(m.id)?.(m);return;}
 if(m.method==='initialize')return send({id:m.id,result:{protocolVersion:cfg.protocol||1,agentInfo:{name:cfg.agentName||(cfg.codex?'codex-acp':'fake-agent'),title:cfg.agentTitle}}});
 if(m.method==='session/new'){if(m.params&&m.params.cwd)process.chdir(m.params.cwd);if(cfg.helperExit){spawn('sleep',['4'],{stdio:['ignore','inherit','inherit'],detached:true}).unref();process.exit(3);}
  if(cfg.dieOnNew)process.exit(3);return send({id:m.id,result:{sessionId:'s',configOptions:options}});}
 if(m.method==='session/set_config_option'){
  options=options.map(o=>o.id===m.params.configId?{...o,currentValue:m.params.value}:o);
  if(cfg.resetModel && m.params.configId==='mode')options[0].currentValue='default';
  const echoed=cfg.echo==='missing'?{}:{configOptions:cfg.echo==='malformed'?{}:options.map(o=>cfg.echo==='wrong'&&o.id===m.params.configId?{...o,currentValue:'wrong'}:cfg.echoModel&&o.id==='model'?{...o,currentValue:cfg.echoModel}:o)};
  return send({id:m.id,result:echoed});
 }
 if(m.method==='session/prompt'){
  if(cfg.honorCancel||cfg.errorOnTerm)cfg.promptId=m.id;
  if(cfg.silent)return;
  if(cfg.hard){setInterval(()=>send({method:"session/update",params:{sessionId:"s",update:{sessionUpdate:"agent_message_chunk",content:{type:"text",text:"."}}}}),300);return;}
  const results=[];
  for(const request of cfg.requests||[])results.push(await ask(request.method,request.params));
  for(let i=0;i<(cfg.objectIdFlood||0);i++){const pad='p'.repeat(1<<20);results.push(await ask('session/request_permission',{toolCall:{kind:{padding:pad},toolCallId:{padding:pad}},options:[{kind:'reject_once',optionId:'reject'}]}));}
  if(cfg.mutate)fs.writeFileSync('tracked.txt','changed');
  if(cfg.symlinkAnswer)fs.symlinkSync(process.env.FAKE_OUTSIDE,'answer.txt');
  if(cfg.hardlinkAnswer)fs.linkSync(process.env.FAKE_OUTSIDE,'answer.txt');
  if(cfg.lateOverflow){const chunkLine=text=>JSON.stringify({jsonrpc:'2.0',method:'session/update',params:{sessionId:'s',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text}}}});
   for(let i=0;i<31;i++)send({method:'session/update',params:{sessionId:'s',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:'x'.repeat(1<<20)}}}});
   process.stdout.write(chunkLine('x'.repeat((1<<20)-11)+'\\nVERDICT: A')+'\\n'+JSON.stringify({jsonrpc:'2.0',id:m.id,result:{stopReason:'end_turn'}})+'\\n'+chunkLine('y')+'\\n');
   return;}
  if(cfg.newlineFlood){for(let i=0;i<32;i++)process.stdout.write('\\n'.repeat(1<<16));}
  if(cfg.bigLine){process.stdout.write('x'.repeat(cfg.bigLine));await new Promise(r=>setTimeout(r,200));}
  for(let i=0;i<(cfg.bigChunks||0);i++)send({method:'session/update',params:{sessionId:'s',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:'x'.repeat(1<<20)}}}});
  if(cfg.manyTools)process.stdout.write(Array.from({length:cfg.manyTools},(_,i)=>JSON.stringify({jsonrpc:'2.0',method:'session/update',params:{sessionId:'s',update:{sessionUpdate:'tool_call',toolCallId:'t'+i,kind:'read',status:'pending'}}})).join('\\n')+'\\n');
  for(const f of cfg.writeFiles||[]){const d=f.slice(0,f.lastIndexOf('/')+1);if(d)fs.mkdirSync(d,{recursive:true});fs.writeFileSync(f,'written');}
  for(const f of cfg.removeFiles||[])fs.rmSync(f);
  for(const [a,b] of cfg.renameBytes||[])fs.renameSync(Buffer.from(a,'latin1'),Buffer.from(b,'latin1'));
  if(cfg.removeGit)fs.rmSync('.git',{recursive:true,force:true});
  for(const args of cfg.git||[])execFileSync('git',args);
  for(const update of cfg.toolUpdates||[])send({method:'session/update',params:{sessionId:'s',update}});
  if(cfg.afterReply)setTimeout(()=>{for(let i=0;i<34;i++)send({method:'session/update',params:{sessionId:'s',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text:'z'.repeat(1<<20)}}}});},50);
  const chunk=text=>send({method:'session/update',params:{sessionId:'s',update:{sessionUpdate:'agent_message_chunk',content:{type:'text',text}}}});
  const finish=()=>{const usage=cfg.turnUsages?cfg.turnUsages[promptTurn++]:cfg.usage;chunk(JSON.stringify({results,options,env:cfg.reportEnv?Object.keys(process.env):undefined})+(cfg.noVerdict?'':'\\nVERDICT: A'));send({id:m.id,result:{stopReason:cfg.cancelled?'cancelled':'end_turn',...(usage!==undefined?{usage}:{})}});};
  if(cfg.chatty){const timer=setInterval(()=>chunk('.'),100);setTimeout(()=>{clearInterval(timer);finish();},1800);}else finish();
 }
});
`;
/**
 * @param {any} config
 * @param {string[]} flags
 */
export function run(
  config = {},
  flags = [],
  // Returns the directory to launch from when a test needs one other than the repo.
  prepare = /** @type {(root: string, dir: string) => string | void} */ (() => {}),
  runtime = process.execPath,
  clientPath = client,
) {
  const dir = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP || tmpdir(), "acp-review-"));
  const root = join(dir, "repo");
  mkdirSync(root);
  // Stand-in programs live in their own folder, outside the run directory (a test may make that one a
  // checkout, and the client refuses a program folder inside the checkout).
  const shims = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP || tmpdir(), "acp-shims-"));
  writeFileSync(join(shims, "fake.mjs"), fake);
  // Links in the trusted program folder, as a tool folder can hold one into a checkout.
  for (const [name, target] of Object.entries(config.shimLinks ?? {})) {
    symlinkSync(String(target).replaceAll("%DIR%", dir), join(shims, name));
  }
  // A launch the client identifies by a whole path segment of the script an interpreter runs.
  const fakePath = config.fakeSegment
    ? join(shims, config.fakeSegment, "fake.mjs")
    : join(shims, "fake.mjs");
  if (config.fakeSegment) {
    mkdirSync(join(shims, config.fakeSegment));
    writeFileSync(fakePath, fake);
  }
  // Executables named like the agents they stand for; they start the fake (POSIX only).
  /** @param {string} name @param {string} body */
  const shim = (name, body) => {
    writeFileSync(join(shims, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    return join(shims, name);
  };
  const env = { ...config.env };
  for (const [key, value] of Object.entries(env)) {
    env[key] = String(value).replaceAll("%DIR%", dir);
  }
  flags = flags.map((flag) => flag.replaceAll("%DIR%", dir));
  if (config.codexShim) {
    env.CODEX_PATH = shim(
      "codex",
      config.codexShim === "fail"
        ? "exit 1"
        : config.codexShim === "from-cwd"
          ? // The review root's own MCP server is listed only when the command runs there.
            `if [ -e ./project-mcp ]; then echo '[{"name":"project"}]'; else echo '[]'; fi`
          : `echo '${JSON.stringify(config.codexShim)}'`,
    );
  }
  // The tests must not read the developer's own Devin config.
  if (config.devinShim && !("XDG_CONFIG_HOME" in env)) {
    env.XDG_CONFIG_HOME = join(dir, "xdg-empty");
  }
  const serverArgs = (config.serverArgs || []).map((/** @type {string} */ a) =>
    a.replaceAll("%FAKE%", fakePath).replaceAll("%DIR%", dir),
  );
  const launcher = config.launcher || (config.devinShim ? "devin" : "");
  const server = config.serverNotFound
    ? ["/definitely-missing-acp-agent"]
    : launcher
      ? [shim(launcher, `exec "${process.execPath}" "${fakePath}" "$@"`), ...serverArgs]
      : [process.execPath, fakePath, ...serverArgs];
  const outside = join(dir, "outside.txt");
  if (config.symlinkAnswer || config.hardlinkAnswer) {
    writeFileSync(outside, "keep");
    env.FAKE_OUTSIDE = outside;
  }
  writeFileSync(join(dir, "prompt.md"), "Review the supplied scope.");
  writeFileSync(join(root, "inside.txt"), "inside");
  const launchRoot = prepare(root, dir) || root;
  for (const request of config.requests || []) {
    if (request.params?.path === "OUTSIDE_ABSOLUTE") {
      request.params.path = join(dir, "outside.txt");
    }
  }
  // The server's log is outside `dir` when a test makes `dir` itself a checkout: a variable that names a
  // path inside the checkout is refused.
  const logDir = config.logOutside ? mkdtempSync(join(tmpdir(), "acp-log-")) : dir;
  try {
    const out = config.outInRoot ? join(root, "answer.txt") : join(dir, "out.txt"),
      log = join(logDir, "log.jsonl");
    if (config.outMode !== undefined) {
      writeFileSync(out, "old", { mode: config.outMode });
      chmodSync(out, config.outMode);
    }
    const [serverExe, ...serverAll] = server;
    const agent =
      config.seatAgent ?? (launcher === "devin" ? "devin" : launcher === "agy" ? "agy" : "other");
    // The profiles of devin and agy already start `acp`.
    const serverRest =
      (agent === "devin" || agent === "agy") && serverAll[0] === "acp"
        ? serverAll.slice(1)
        : serverAll;
    const result = spawnSync(
      runtime,
      [
        clientPath,
        "--seat-agent",
        agent,
        "--server-exe",
        serverExe ?? "",
        ...serverRest.map((a) => `--server-arg=${a}`),
        "--bin-dir",
        shims,
        join(dir, "prompt.md"),
        out,
        launchRoot,
        "--verdict",
        "VERDICT:",
        ...flags,
      ],
      {
        env: {
          ...process.env,
          // The client narrows the seat's environment; the fake needs these three to run.
          ACP_PANEL_PASS_ENV: "FAKE_",
          ...config.env,
          ...env,
          FAKE_CONFIG: JSON.stringify(config),
          FAKE_LOG: log,
        },
        encoding: "utf8",
        timeout: config.killAfter ?? (config.hard ? 75000 : 12000),
        killSignal: "SIGTERM",
      },
    );
    if (config.killAfter === undefined) {
      assert.ifError(result.error);
    }
    return {
      code: result.status,
      text: existsSync(out) ? readFileSync(out, "utf8") : "",
      error: result.stderr,
      log: existsSync(log)
        ? readFileSync(log, "utf8")
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line))
        : [],
      unexpected: existsSync(join(root, "terminal-ran")),
      outside:
        config.symlinkAnswer || config.hardlinkAnswer ? readFileSync(outside, "utf8") : undefined,
      outMode: existsSync(out) ? statSync(out).mode & 0o777 : undefined,
      // Files a test's own setup left in the run directory, read before it is removed.
      read: Object.fromEntries(
        (config.readBack || []).map((/** @type {string} */ name) => [
          name,
          existsSync(join(dir, name)) ? readFileSync(join(dir, name), "utf8") : null,
        ]),
      ),
      launch: existsSync(`${log}.launch`)
        ? JSON.parse(readFileSync(`${log}.launch`, "utf8"))
        : null,
    };
  } finally {
    removeDir(dir);
    rmSync(shims, { recursive: true, force: true });
    if (logDir !== dir) {
      rmSync(logDir, { recursive: true, force: true });
    }
  }
}
// A seat's runtime writes its own bundled skills under skills/system/ (Codex does this at session start).
export const RUNTIME_SKILL = "skills/system/run-workflow/SKILL.md";
/** @param {string} root */
export function gitRepoWithTracked(root) {
  assert.equal(spawnSync("git", ["init", "-q", root]).status, 0);
  writeFileSync(join(root, "tracked.txt"), "before");
  assert.equal(spawnSync("git", ["-C", root, "add", "tracked.txt"]).status, 0);
}
// ---- credential isolation, permission kinds, mode fallback, --no-web, policy hook ----
export const POSIX_ONLY = {
  skip: process.platform === "win32" ? "needs POSIX executables" : false,
};
export const SECRETS = {
  OPENAI_API_KEY: "o",
  ANTHROPIC_API_KEY: "a",
  GH_TOKEN: "g",
  SSH_AUTH_SOCK: "/agent.sock",
  GOOGLE_APPLICATION_CREDENTIALS: "/key.json",
  AWS_ACCESS_KEY_ID: "k",
  DEVIN_API_KEY: "d",
  CURSOR_API_KEY: "c",
  XAI_API_KEY: "x",
  BUN_AUTH_TOKEN: "b",
  XDG_SECRET: "s",
};
/** @param {{ launch: { env: string[] } | null }} r */
export const seatEnvNames = (r) => new Set(r.launch?.env ?? []);
// Each agent's server: a stand-in program named like the agent's own, started by absolute path, that
// starts the fake. A Codex seat also needs `codex mcp list --json` to work, so it gets a shim that lists
// no servers.
export const CODEX_LAUNCH = {
  seatAgent: "codex",
  launcher: "codex-acp",
  codexShim: /** @type {unknown[]} */ ([]),
};
export const CLAUDE_LAUNCH = { seatAgent: "claude", launcher: "claude-agent-acp" };
/** @param {string} body */
export const policyModule = (body) => (/** @type {string} */ _root, /** @type {string} */ dir) => {
  writeFileSync(join(dir, "policy.mjs"), body);
};
/** @param {string[]} kinds */
export const permissionRequests = (kinds) =>
  kinds.map((kind) => ({
    method: "session/request_permission",
    params: {
      toolCall: kind === "none" ? {} : { kind },
      options: [
        { kind: "allow_once", optionId: "allow" },
        { kind: "reject_once", optionId: "reject" },
      ],
    },
  }));
/**
 * @param {string[]} flags
 * @param {string[]} kinds
 * @param {any} config
 */
export const outcomes = (flags, kinds, config = {}) => {
  const r = run({ ...config, requests: permissionRequests(kinds) }, flags);
  assert.equal(r.code, 0, r.error);
  return JSON.parse(r.text.split("\n")[0] ?? "").results.map(
    (/** @type {any} */ row) => row.result.outcome.optionId,
  );
};
export const KINDS = [
  "read",
  "search",
  "think",
  "fetch",
  "execute",
  "edit",
  "delete",
  "move",
  "other",
  "none",
];
/**
 * @param {string | undefined} kind
 * @param {string} [status]
 * @param {Record<string, unknown>} [extra]
 */
export const toolUpdate = (kind, status = "completed", extra = {}) => ({
  sessionUpdate: "tool_call",
  toolCallId: "t1",
  kind,
  status,
  title: "tool",
  ...extra,
});

/**
 * An agy shim plus the user's login file under a fake home; the shim is the `agy` the client launches.
 * @param {string} token
 */
export const agyHome = (token) => (/** @type {string} */ _root, /** @type {string} */ dir) => {
  const login = join(dir, "home", ".gemini", "antigravity-cli");
  mkdirSync(login, { recursive: true });
  writeFileSync(join(login, "antigravity-oauth-token"), token);
  // Other user files an agy seat must not be shown.
  writeFileSync(join(dir, "home", ".gemini", "settings.json"), '{"mcpServers":{}}');
};
export const AGY = { launcher: "agy", serverArgs: ["acp"], env: { HOME: "%DIR%/home" } };
export const AGY_FLAGS = ["--policy-option", "agy-masked"];
