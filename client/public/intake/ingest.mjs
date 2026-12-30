// Portable, static catalogue reader. Treat every field as untrusted plain text.
// Never evaluate source, load reporters, dereference imports or follow XML entities.
const MiB = 1024 * 1024;
const clean = (s, max = 320) => typeof s === 'string'
  ? s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,max) : '';
function framework(path, text) {
  const s = path + '\n' + text;
  if (/playwright|@playwright\/test/i.test(s)) return 'Playwright';
  if (/cypress|\.cy\.|\bcy\.(visit|get|mount)\(/i.test(s)) return 'Cypress';
  if (/\bvitest\b/i.test(s)) return 'Vitest';
  if (/\bjest\b/i.test(s)) return 'Jest';
  if (/\bkarma\b/i.test(s)) return 'Karma';
  if (/\bjasmine\b|@angular\/core\/testing/i.test(s)) return 'Jasmine';
  if (/node:test/.test(s)) return 'node:test';
  if (/\bmocha\b/i.test(s)) return 'Mocha';
  if (/\.py$/i.test(path)) return /playwright/i.test(text) ? 'Playwright' : 'Python';
  if (/\.feature$/i.test(path)) return 'Gherkin';
  if (/\.java$/i.test(path)) return 'JUnit';
  if (/\.go$/i.test(path)) return 'Go';
  return 'JS globals';
}
function category(hint, fw, path, text='') {
  const classify = s => /component|\.tsx$|\.jsx$|\bmount\(|TestBed/i.test(s) ? 'component'
    : /e2e|end[- ]?to[- ]?end|\.cy\./i.test(s) ? 'e2e'
    : /integration/i.test(s) ? 'integration' : /unit/i.test(s) ? 'unit' : '';
  return classify(hint) || classify(path) || classify(text) ||
    (/playwright|cypress|gherkin/i.test(fw) ? 'e2e' : 'unknown');
}
function* cases(path, text, warn) {
  if (/\.json$/i.test(path)) {
    const doc = JSON.parse(text);
    const rows = Array.isArray(doc) ? doc : doc?.tests;
    if (!Array.isArray(rows)) throw Error('Expected a tests array');
    const defaultFramework=clean(doc.framework,60)||'Manifest';
    const defaultType=clean(doc.type,40);
    let unsupported=0, malformed=0;
    for (let row of rows) {
      if (typeof row === 'string') row = {title:row};
      const originalId = row?.id ?? row?.originalId ?? '';
      const source = row?.source ?? '';
      // Never truncate or coerce an identity into another case's key.
      if ((!Number.isSafeInteger(originalId) && clean(originalId,320)!==originalId)
          || clean(source)!==source) {
        unsupported++;
        continue;
      }
      // Expand one level only. Treat every variant as untrusted input.
      const claims = row?.conflicts ?? row?.variants;
      if (row && typeof row==='object' && ('conflicts' in row || 'variants' in row)) {
        if (!Array.isArray(claims) || claims.length<2 ||
            claims.some(v=>!clean(v?.title) || !['pending','passed','failed','skipped'].includes(v.status))) {
          malformed++;
          continue;
        }
      }
      const reports = claims ?? [row];
      for (const report of reports) {
        yield {originalId,source,groupSize:reports.length,title:report?.title ?? report?.name,
          framework:report?.framework ?? defaultFramework,type:report?.type ?? defaultType,
          steps:report?.steps,expected:report?.expected,status:report?.status};
      }
    }
    if (malformed) warn(malformed+' malformed conflict groups rejected.');
    if (unsupported) warn(unsupported+' unsupported IDs or sources skipped. Use plain text up to 320 characters or a safe integer ID.');
    return;
  }
  if (/\.xml$/i.test(path)) {
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error('XML declarations with external resources are disabled');
    if (typeof DOMParser === 'undefined') throw Error('JUnit XML requires a browser XML parser');
    const doc = new DOMParser().parseFromString(text,'application/xml');
    if (doc.querySelector('parsererror') || !['testsuite','testsuites'].includes(doc.documentElement.localName))
      throw Error('Expected a JUnit testsuite or testsuites document');
    for (const t of doc.getElementsByTagNameNS('*','testcase')) {
      const name = t.getAttribute('name');
      if (name) yield {title:[t.getAttribute('classname'), name].filter(Boolean).join(' › '),
        framework:'JUnit XML',source:t.getAttribute('file'),
        status:t.querySelector('failure,error') ? 'failed' : t.querySelector('skipped') ? 'skipped' : 'passed'};
    }
    return;
  }
  const fw = framework(path,text);
  const type = category('',fw,path,text);
  let pattern;
  if (/\.feature$/i.test(path)) pattern = /^\s*Scenario(?: Outline| Template)?:[ \t]*(.+)$/gim;
  else if (/\.py$/i.test(path)) pattern = /^[ \t]*(?:async\s+)?def\s+(test\w*)\s*\(/gm;
  else if (/\.go$/i.test(path)) pattern = /^func\s+(Test\w+)\s*\(/gm;
  else if (/\.java$/i.test(path)) pattern = /@(?:Parameterized)?Test\b[^{};]{0,250}?\bvoid\s+(\w+)\s*\(/g;
  else if (/\.(?:[cm]?[jt]sx?)$/i.test(path)) {
    // Static JS declarations only. Skip comments and quoted examples.
    const tokens = text.matchAll(/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|`(?:\\[\s\S]|[^`\\])*`|[\w$]+|[^\s]/g);
    const suites = [];
    let depth=0, prev='', pending='', call='', stage=0, dynamic=0, modifier='';
    for (const [t] of tokens) {
      if (t.startsWith('//') || t.startsWith('/*')) continue;
      if (t === '{') {
        depth++;
        if (pending) suites.push({depth,title:pending});
        pending='';
      } else if (t === '}') {
        if (suites.at(-1)?.depth === depth) suites.pop();
        depth--;
      } else if (t === ';') pending='';
      if (stage === 3) {
        if (/^['"`]/.test(t) && !t.includes('${')) {
          const title=t.slice(1,-1).replace(/\\(['"`\\])/g,'$1');
          if (/describe|suite|context/.test(call)) pending=title;
          else if (title) yield {title:[...suites.slice(-5).map(x=>x.title),title].join(' › '),framework:fw,type};
        } else dynamic++;
        stage=0;
      } else if (stage === 2) {
        modifier=t;
        stage=/^(skip|only|todo|fixme|concurrent|serial|parallel|describe|each)$/.test(modifier) ? 1 : 0;
        if (modifier==='describe') call='describe';
      } else if (stage === 1) {
        stage=t==='.' ? 2 : t==='(' ? 3 : 0;
      } else if (prev!=='.' && /^(test|[fx]?it|[fx]?describe|context|suite|specify)$/.test(t)) {
        call=t; stage=1;
      }
      prev=t;
    }
    if (dynamic) warn('Dynamic or parameterized declarations skipped. Export a JSON manifest or JUnit XML for expanded cases.');
    return;
  } else throw Error('Unsupported file. Export a JSON manifest or JUnit XML.');
  for (const m of text.matchAll(pattern)) yield {title:m[1],framework:fw,type};
}
export async function ingest(files) {
  const tests=[], warnings=[], seen=new Map();
  let total=0, count=0, reports=0;
  let truncated=false;
  function finish() {
    // Canonicalize once, including on early return at the report limit.
    for (const t of tests) {
      if (!t.conflicts) continue;
      const ordered=t.conflicts.map(v=>[JSON.stringify(v),v]);
      ordered.sort(([a],[b])=>a<b?-1:a>b?1:0);
      t.conflicts=ordered.map(([,v])=>v);
      Object.assign(t,t.conflicts[0],{status:'pending'});
    }
    if (truncated) {
      for (const test of tests) Object.assign(test,{status:'pending',incomplete:true});
      warnings[warnings.length-1]+=' Incomplete batch. Editing and export disabled. Reimport smaller batches.';
    }
    return {tests,warnings};
  }
  for (const file of files) {
    if (++count>100) { truncated=true; warnings.push('Stopped at 100 files.'); break; }
    const path=clean(file?.webkitRelativePath || file?.name);
    const warn=reason=>warnings.push((path || 'Unnamed file')+': '+reason);
    if (!path || !Number.isSafeInteger(file.size) || file.size<0 || file.size>MiB) {
      warn('Invalid file or exceeds 1 MiB.'); continue;
    }
    if ((total+=file.size)>8*MiB) {truncated=true;warn('Batch exceeds 8 MiB.');break;}
    let invalid=0, duplicates=0, added=0;
    try {
      const text=await file.text();
      if (text.length>MiB || text.includes('\0')) throw Error('Expected UTF-8 text');
      for (const row of cases(path,text,warn)) {
        const title=clean(row.title), source=clean(row.source)||path;
        const framework=clean(row.framework,60)||'Manifest';
        if (!title) {invalid++;continue;}
        const type=category(clean(row.type,40),framework,source);
        const originalId=row.originalId ?? '';
        const key=JSON.stringify(originalId!=='' ? [source,originalId] : [source,title,framework,type]);
        let hash=2166136261;
        for (let i=0;i<key.length;i++) hash=Math.imul(hash^key.charCodeAt(i),16777619);
        const steps = Array.isArray(row.steps) ? row.steps.slice(0,30).map(s=>clean(s,500)).filter(Boolean) : [];
        const expected = clean(row.expected,1000);
        const status = ['passed','failed','skipped','pending'].includes(row.status) ? row.status : 'pending';
        const variant={title,framework,type,steps,expected,status};
        const signature=JSON.stringify(variant);
        const prior=seen.get(key);
        if (prior?.signatures.has(signature)) {duplicates++;continue;}
        if (reports>=5000 || (!prior && reports+(row.groupSize||1)>5000)) {
          // Do not return an accepted claim if its dissent was cut off.
          if (prior) tests.splice(tests.indexOf(prior.test),1);
          truncated=true;
          warn('Stopped at 5,000 tests. Incomplete case omitted. Split the batch and retry.');
          return finish();
        }
        reports++;
        if (prior) {
          prior.signatures.add(signature);
          prior.test.conflicts ??= [prior.first];
          prior.test.conflicts.push(variant);
          prior.test.status='pending';
          if (prior.test.conflicts.length===2) warn('Conflicting reports for '+(originalId||title)+'. Acceptance pending.');
        } else {
          const test={originalId,source,...variant,id:'spec-'+(hash>>>0).toString(36)+'-'+tests.length};
          seen.set(key,{test,first:variant,signatures:new Set([signature])});
          tests.push(test);
        }
        added++;
      }
      if (duplicates) warn(duplicates+' duplicate declarations skipped.');
      if (invalid) warn(invalid+' entries without titles skipped.');
      if (!added&&!duplicates&&!invalid) warn('No static cases detected. Use JSON or JUnit XML.');
    } catch(e) {warn(e instanceof SyntaxError?'Invalid JSON':clean(e.message)||'Unable to read file');}
  }
  return finish();
}

export function exportCases(tests) {
  if (tests.some(t=>t.incomplete)) throw Error('Incomplete batch');
  return {tests:tests.map(({originalId,id,...report})=>({
    ...report, id:originalId==='' ? undefined : originalId
  }))};
}
