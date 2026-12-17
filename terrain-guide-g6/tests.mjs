import test from 'node:test';
import assert from 'node:assert/strict';
import {FieldGuide,PrivateCapture} from './field.mjs';
import {allShadowTests} from './shadow.mjs';
import {runStatusTests} from './status.mjs';
const epoch=1700000000000;
const pos=(s,{lat=48,lon=0.1,speed=0,accuracy=3}={})=>({timestamp:epoch+s*1000,coords:{latitude:lat,longitude:lon,speed,accuracy}});
test('92 shadow and 14 status controls retained',()=>{assert.equal(allShadowTests().passed,92);assert.equal(runStatusTests().passed,14);});
test('ready advances only on observed ready or timeout',()=>{const g=new FieldGuide();g.observe(1000,'moving');assert.equal(g.step.id,'acquisition');g.tick(120000);assert.equal(g.step.id,'roulage-1');assert.equal(g.events[0].type,'phase-non-observee');});
function move(g,t,seconds){for(let i=0;i<=seconds;i++)g.observe(t+i*1000,'moving');}
function still(g,t,seconds){for(let i=0;i<=seconds;i++)g.observe(t+i*1000,'still');}
test('30 and 75 seconds are separate; >60 long observation',()=>{const g=new FieldGuide();g.observe(0,'ready');move(g,1000,120);assert.equal(g.step.id,'arret-1');still(g,122000,29);assert.equal(g.step.id,'arret-1');g.observe(152000,'still');assert.equal(g.step.id,'roulage-2');move(g,153000,180);assert.equal(g.step.id,'arret-2');still(g,334000,60);assert.equal(g.step.id,'arret-2');still(g,395000,13);assert.equal(g.step.id,'arret-2');g.observe(409000,'still');assert.equal(g.step.id,'suite');});
test('optional stop skipped safely without false observed event',()=>{const g=new FieldGuide();g.observe(0,'ready');move(g,1000,120);assert.equal(g.step.id,'arret-1');g.tick(421000);assert.equal(g.step.id,'roulage-2');assert.ok(g.events.some(e=>e.id==='arret-1'&&e.type==='phase-non-observee'));assert.ok(!g.events.some(e=>e.id==='arret-1'&&e.type==='phase-observee'));});
test('GPS gap resets stop duration',()=>{const g=new FieldGuide();g.observe(0,'ready');move(g,1000,120);still(g,122000,20);g.gap(143000);still(g,144000,20);assert.equal(g.step.id,'arret-1');});
test('private capture starts on recent stationary fixes and does not export coordinates',()=>{const c=new PrivateCapture();for(let i=0;i<=2;i++)c.observe(pos(i),epoch+i*1000,i*1000);assert.equal(c.r.phase(),'recording');for(let i=3;i<=8;i++)c.observe(pos(i),epoch+i*1000,i*1000);c.stop(epoch+8000,'Arrêt volontaire');assert.equal(c.summary().continuous,true);assert.equal(c.raw().points.length,6);assert.ok(!JSON.stringify(c.summary()).includes('48'));assert.equal(c.summary().coordinatesExported,false);assert.equal(c.summary().referenceApproved,false);});
test('faster fixes downsampled without interpolation',()=>{const c=new PrivateCapture();for(let i=0;i<=8;i++){const t=epoch+i*500;c.observe({...pos(0),timestamp:t},t,i*500);}assert.equal(c.r.phase(),'recording');assert.equal(c.raw().points.length,2);});
test('no late starts after ready timeout',()=>{const c=new PrivateCapture();c.expire();for(let i=0;i<=5;i++)c.observe(pos(i),epoch+i*1000,i*1000);assert.equal(c.r.phase(),'readying');assert.equal(c.summary().lateStartPrevented,true);});
test('automatic closure or network loss marks trace incomplete',()=>{const c=new PrivateCapture();for(let i=0;i<=8;i++)c.observe(pos(i),epoch+i*1000,i*1000);c.flag('network');c.stop(epoch+8000,'Page masquée');assert.equal(c.summary().continuous,false);assert.ok(c.summary().issues.includes('network'));assert.ok(c.summary().issues.includes('hidden'));});
