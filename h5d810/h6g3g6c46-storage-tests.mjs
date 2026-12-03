
import {parseGPX,summary,saveGPX,listGPX,clearTestDB,DB_NAME} from './h6g3g6c46-gpx.mjs';export async function runTests(){const testDB='CycloCoach-GPX-C41-test-'+crypto.randomUUID();const results=[];const enc=s=>new TextEncoder().encode(s);const p=s=>parseGPX(enc(s));const g=s=>`<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1">${s}</gpx>`;const pt=(lat,lon,ele='')=>`<trkpt lat="${lat}" lon="${lon}">${ele}</trkpt>`;const seg=s=>`<trkseg>${s}</trkseg>`;const tr=s=>`<trk>${s}</trk>`;const base=g(tr(seg(pt(49,0,'<ele>10</ele>')+pt(49.001,0,'<ele>20</ele>'))));async function test(name,fn){try{if(!await fn())throw Error('assertion');results.push([name,true]);}catch(e){results.push([name,false,String(e)]);}}function reject(s){try{p(s);return false;}catch{return true;}}
await test('GPX 1.1 et distance',()=>{const x=p(base);return x.pointCount===2&&Math.abs(summary(x.items[0]).distanceMetres-111.195)<.1;});
await test('Altitude intégrale',()=>summary(p(base).items[0]).couvertureAltitude===1);
await test('Altitude manquante',()=>summary(p(g(tr(seg(pt(49,0)+pt(49.001,0,'<ele>20</ele>'))))).items[0]).couvertureAltitude===0);
await test('Pas de liaison des segments',()=>{const x=p(g(tr(seg(pt(49,0)+pt(49.001,0))+seg(pt(50,0)+pt(50.001,0)))));return Math.abs(summary(x.items[0]).distanceMetres-222.39)<.1;});
await test('Itinéraire',()=>p(g('<rte><rtept lat="49" lon="0"/><rtept lat="49.001" lon="0"/></rte>')).items[0].type==='itineraire');
await test('Traces et itinéraires distincts',()=>p(g(tr(seg(pt(49,0)+pt(49.001,0)))+'<rte><rtept lat="49" lon="0"/><rtept lat="49.001" lon="0"/></rte>')).items.length===2);
await test('GPX 1.0',()=>p(base.replaceAll('1.1','1.0').replace('/1/1','/1/0')).version==='1.0');
await test('Préfixe XML',()=>p(base.replace(/<(\/?)(gpx|trk|trkseg|trkpt|ele)/g,'<$1x:$2').replace('xmlns=','xmlns:x=')).pointCount===2);
await test('XML cassé refusé',()=>reject('<gpx><trk>'));
await test('Latitude hors limite',()=>reject(g(tr(seg(pt(91,0)+pt(49,0))))));
await test('Longitude hors limite',()=>reject(g(tr(seg(pt(49,181)+pt(49,0))))));
await test('Coordonnée vide',()=>reject(g(tr(seg(pt('',0)+pt(49,0))))));
await test('Waypoint seul refusé',()=>reject(g('<wpt lat="49" lon="0"/>')));
await test('Point unique refusé',()=>reject(g(tr(seg(pt(49,0))))));
await test('Points identiques refusés',()=>reject(g(tr(seg(pt(49,0)+pt(49,0))))));
await test('DTD refusée',()=>reject('<!DOCTYPE gpx>'+base));
await test('Faux espace de noms refusé',()=>reject(base.replace('http://www.topografix.com/GPX/1/1','https://invalid.test')));
await test('Pas de guidage autorisé',()=>summary(p(base).items[0]).navigationValidee===false);
await test('Stockage et réimportation identique',async()=>{const f=new File([base],'test.gpx');const a=await saveGPX(f,testDB),b=await saveGPX(new File([base],'autre.gpx'),testDB);return a.id===b.id&&b.duplicate;});
await test('Original exact après stockage',async()=>{const r=(await listGPX(testDB)).find(e=>e.name==='test.gpx');return r&&await r.original.text()===base;});
await test('Isolation : base de test distincte',()=>testDB!==DB_NAME);
await test('Import invalide ne crée aucun enregistrement',async()=>{const before=(await listGPX(testDB)).length;try{await saveGPX(new File(['<gpx>'],'invalide.gpx'),testDB);return false;}catch{return (await listGPX(testDB)).length===before;}});
await test('Suppression de la base réelle interdite',async()=>{try{await clearTestDB(DB_NAME);return false;}catch{return true;}});
await test('Nettoyage de la base de test uniquement',async()=>{await clearTestDB(testDB);return true;});
return results;}
