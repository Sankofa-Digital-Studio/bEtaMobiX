// This loopback fixture tests the evidence pipeline, not the hosted product.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getLogicBlocksForApp, completeEvidence } from "../server/evidenceEngine.mjs";
import { runStudioEvidence } from "../server/studioEvidence.mjs";

const fixture = createServer((_req,res) => {
  res.setHeader("content-type","text/html");
  res.end(`<!doctype html><style>input{width:42px;height:42px}</style>
    <h1>Computer Practice workspace</h1>
    <details class="capability-disclosure"><summary>What this workspace supports</summary>
    <dl>${Array.from({length:6},(_,i)=>'<dt><a href="#learning">'+(i || 'Course coverage')+'</a></dt>').join('')}</dl></details>
    <button onclick="start()">Start timed quiz</button>
    <script>
      onhashchange=()=>{ if(location.hash==="#learning") document.body.innerHTML="<h1>Mastery pathway</h1>" }
      function start(){
        localStorage.setItem("started","1");
        document.body.innerHTML='<fieldset class="options"><label><input type="radio">Sample answer</label></fieldset>';
        const input=document.querySelector("input");
        input.checked=localStorage.getItem("answer")==="1";
        input.onchange=()=>localStorage.setItem("answer","1");
      }
      if(localStorage.getItem("started")) start();
    </script>`);
});
fixture.listen(0,"127.0.0.1");
await once(fixture,"listening");
const evidenceStoreDir=fs.mkdtempSync(path.join(os.tmpdir(),"studio-fixture-"));
try {
  const appId="sankofa-computelab";
  const blocks=getLogicBlocksForApp(appId);
  const {gallery,result}=await runStudioEvidence({
    runId:"sample-only",appId,blocks,evidenceStoreDir,
    targetUrl:"http://127.0.0.1:"+fixture.address().port,
    async execute(command,args,cwd){
      const child=spawn(command,args,{cwd,stdio:"inherit"});
      const [exitCode]=await once(child,"close");
      return {exitCode};
    },
  });
  assert.equal(result.exitCode,0);
  console.table(gallery.map(({id,verdict})=>({id,verdict})));
  assert.ok(completeEvidence(gallery,blocks));
  assert.equal(fs.readdirSync(path.join(evidenceStoreDir,"sample-only")).length,8);
} finally {
  fixture.close();
  fs.rmSync(evidenceStoreDir,{recursive:true,force:true});
}
