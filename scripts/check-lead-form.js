#!/usr/bin/env node
// Guards the lead form (#discovery-form -> HubSpot Forms API v3).
// Static checks on every source template and built page that posts to HubSpot.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const PORTAL='343087614', GUID='e66cbddb-8b74-4166-ab13-6ea81df11466';
const dirs=[path.join(root,'templates/pages'),root];
const files=[];
for(const d of dirs){ for(const f of fs.readdirSync(d)){ if(f.endsWith('.html')) files.push(path.join(d,f)); } }
const bad=[]; let n=0;
const need=(ok,f,msg)=>{ if(!ok) bad.push(path.relative(root,f)+': '+msg); };
for(const f of files){
  const s=fs.readFileSync(f,'utf8');
  if(!s.includes('api.hsforms.com')) continue; n++;
  need(s.includes('submissions/v3/integration/submit/'+PORTAL+'/'+GUID),f,'wrong or missing portal/form ID');
  need(/<form[^>]*id="discovery-form"/.test(s),f,'form#discovery-form missing');
  need(/id="firstname"[^>]*required/.test(s)&&/id="email"[^>]*required/.test(s),f,'firstname/email inputs missing or not required');
  need(/e\.preventDefault\(\)/.test(s),f,'submit handler must call preventDefault');
  need(/event':'form_submission_success'/.test(s),f,'form_submission_success dataLayer push missing');
  need(/function tlFail\(/.test(s)&&/form_submission_error/.test(s),f,'visible failure handler (tlFail) missing');
  need(!/alert\('Something went wrong/.test(s),f,'silent alert() failure path is back');
  need(/id="form-success"/.test(s),f,'#form-success element missing');
  need(/id="form-error"|form-error/.test(s),f,'#form-error handling missing');
  // Every script block that mentions hsforms must be valid JS.
  const re=/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi; let m;
  while((m=re.exec(s))){ if(m[1].includes('api.hsforms.com')){ try{ new Function('return async function(){'+m[1]+'\n}'); }catch(e){ bad.push(path.relative(root,f)+': form script syntax error: '+e.message); } } }
}
need(n>0,root,'no pages post to HubSpot at all');
if(bad.length){ console.error('check-lead-form FAILED\n - '+bad.join('\n - ')); process.exit(1); }
console.log('check-lead-form OK: '+n+' files (templates + built) post to HubSpot with the right form ID and a visible failure path.');
