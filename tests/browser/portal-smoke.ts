/** Real browser with synthetic in-memory API, not a live provider or deployment. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createApp } from '../../src/server/app';
import { LocalPortalRepository } from '../../src/server/portal/localPortalRepository';
import { createMemoryDb } from './fixture';
import { WebSocket } from 'ws';

const tmp=await mkdtemp(path.join(os.tmpdir(),'dti-browser-fixture-'));
const password='SyntheticFixtureOnly!2026';
process.env.ADMIN_BOOTSTRAP_EMAIL='admin@fixture.invalid';
process.env.ADMIN_BOOTSTRAP_PASSWORD=password;
const {app}=createApp({db:createMemoryDb(),portalRepo:new LocalPortalRepository({persistDir:null}),
  geminiClient:null,frontDeskPersistence:null,productionStrictMode:false,sessionSecret:'fixture-browser-only-32-character-key',rateLimitMaxOverride:1000});
app.use(express.static(path.resolve('dist')));
app.get('*',(_req,res)=>res.sendFile(path.resolve('dist/index.html')));
const server=app.listen(0,'127.0.0.1');
await new Promise<void>(r=>server.once('listening',r));
const address=server.address();if(!address || typeof address==='string')throw Error('Fixture server failed');
const origin='http://127.0.0.1:'+address.port;
const clientEmail='client@fixture.invalid';
const req=async (url:string,body:unknown)=>fetch(origin+url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
const registered=await (await req('/api/portal/auth/register',{email:clientEmail,password,firstName:'Fixture',lastName:'Client'})).json();
assert.equal(registered.success,true);
assert.equal((await req('/api/portal/auth/verify-email',{token:registered.devVerificationToken})).status,200);
const executable=process.env.CHROME_BIN || 'chromium';
const chrome=spawn(executable,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking',
  '--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=127.0.0.1;localhost',
  '--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+tmp,'about:blank'],{stdio:'ignore'});
let ws:WebSocket|undefined;
const sleep=(n:number)=>new Promise(r=>setTimeout(r,n));
async function until<T>(fn:()=>Promise<T|undefined|false>,message:string):Promise<T> {
  for(let i=0;i<150;i++){const result=await fn().catch(()=>undefined);if(result)return result;await sleep(100);}
  throw Error(message);
}
try {
  const port=await until(async()=>Number((await readFile(path.join(tmp,'DevToolsActivePort'),'utf8')).split('\n')[0])||undefined,'Browser failed to start');
  const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws=new WebSocket(pages.find((p:any)=>p.type==='page').webSocketDebuggerUrl);
  await new Promise<void>((r,j)=>{ws!.once('open',r);ws!.once('error',j);});
  let id=0;const pending=new Map<number,{resolve:(value:any)=>void,reject:(error:Error)=>void}>();
  ws.on('message',raw=>{const data=JSON.parse(String(raw));const next=pending.get(data.id);if(next){pending.delete(data.id);data.error?next.reject(Error(data.error.message)):next.resolve(data.result);}});
  const cdp=(method:string,params:Record<string,unknown>={})=>new Promise<any>((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws!.send(JSON.stringify({id:n,method,params}));});
  const evaluate=async(expression:string)=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error('Browser evaluation failed');return r.result.value;};
  async function login(route:string,email:string,expected:string) {
    await cdp('Page.navigate',{url:origin+route});
    await until(()=>evaluate("Boolean(document.querySelector('input[type=email]') && document.querySelector('input[type=password]'))"),'Login form missing '+route);
    await evaluate(`(() => {const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
      for (const [selector,value] of [['input[type=email]',${JSON.stringify(email)}],['input[type=password]',${JSON.stringify(password)}]]) {
        const input=document.querySelector(selector);set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));}
      document.querySelector('button[type=submit]').click();return true;})()`);
    await until(()=>evaluate(`location.pathname===${JSON.stringify(expected)}`),'Authenticated navigation failed '+route);
  }
  await login('/portal/login',clientEmail,'/portal/dashboard');
  const denied=await evaluate("fetch('/api/admin/system-health').then(r=>r.status)");
  assert.ok([401,403].includes(denied),'Client must not access admin API');
  await cdp('Network.clearBrowserCookies');await cdp('Page.navigate',{url:origin+'/admin/login'});
  await login('/admin/login','admin@fixture.invalid','/admin/dashboard');
  const adminStatus=await evaluate("fetch('/api/admin/system-health',{credentials:'include'}).then(r=>r.status)");
  assert.equal(adminStatus,200,'Admin authenticated API required');
  console.log('PASS: genuine Chromium client and administrator sign-in, route navigation and role isolation (synthetic backend).');
}finally{
  ws?.close();chrome.kill('SIGTERM');server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));await sleep(500);await rm(tmp,{recursive:true,force:true});
}
