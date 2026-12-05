import {fixture,validate,encrypt,decrypt,alter,canonical,count,target,CATEGORIES,MAX_FILE} from './h6g3g6c812-archive.mjs';
export async function runTests(storage=true){const out=[],p='secret-fictif-C812-essai',f=await fixture(1),g=await fixture(2),a=await encrypt(f,p),b=await encrypt(f,p),c=await encrypt(g,p);const eq=(a,b)=>{if(canonical(a)!==canonical(b))throw Error('Valeurs différentes');};const reject=async fn=>{let failed=false;try{await fn();}catch{failed=true;}if(!failed)throw Error('Refus attendu');};async function t(name,fn){try{await fn();out.push({name,ok:true});}catch(e){out.push({name,ok:false,error:e.message});}}const mutate=(k,v)=>canonical({...JSON.parse(a),[k]:v});
await t('12 catégories et 12 objets',()=>eq([CATEGORIES.length,count(f)],[12,12]));
await t('Version 2 : 13 objets',()=>eq(count(g),13));
await t('Aller-retour version 1',async()=>eq(await decrypt(a,p),f));
await t('Aller-retour version 2',async()=>eq(await decrypt(c,p),g));
await t('Sel et nonce nouveaux',()=>{const x=JSON.parse(a),y=JSON.parse(b);if(x.salt===y.salt||x.iv===y.iv||x.ct===y.ct)throw Error('Aléa identique');});
await t('Archive sans secret ni données en clair',()=>{if(a.includes(p)||a.includes('fiction-1')||a.includes('Apprentissage coach'))throw Error('Fuite');});
await t('Mot de passe incorrect',()=>reject(()=>decrypt(a,'secret-incorrect-123')));
await t('Secret trop court',()=>reject(()=>encrypt(f,'court')));
await t('Octet chiffré altéré',()=>reject(()=>decrypt(alter(a),p)));
await t('Fichier tronqué',()=>reject(()=>decrypt(a.slice(0,-10),p)));
await t('Format inconnu',()=>reject(()=>decrypt(mutate('format','autre'),p)));
await t('Paramètre KDF excessif',()=>reject(()=>decrypt(mutate('iterations',999999999),p)));
await t('Algorithme inconnu',()=>reject(()=>decrypt(mutate('cipher','autre'),p)));
await t('Sel remplacé',()=>reject(()=>decrypt(mutate('salt',JSON.parse(b).salt),p)));
await t('Nonce remplacé',()=>reject(()=>decrypt(mutate('iv',JSON.parse(b).iv),p)));
await t('Base64 non valide',()=>reject(()=>decrypt(mutate('ct','!'),p)));
await t('Champ inconnu',()=>reject(()=>decrypt(mutate('extra',1),p)));
await t('Fichier surdimensionné',()=>reject(()=>decrypt('x'.repeat(MAX_FILE+1),p)));
await t('Donnée altérée refusée',()=>reject(()=>validate({...f,hash:'0'})));
await t('Catégorie manquante refusée',()=>{const x=structuredClone(f);delete x.data.FIT;return reject(()=>encrypt(x,p));});
await t('Doublon refusé',()=>{const x=structuredClone(f);x.data.FIT.push(x.data.FIT[0]);return reject(()=>validate(x));});
await t('Version de données inconnue',()=>reject(()=>validate({...f,schema:2})));
await t('Base de production interdite',()=>reject(()=>target('production')));
if(storage){const db=target('cyclocoach-c812-test-'+crypto.randomUUID());try{
await t('Destination initialement vide',async()=>eq(await db.snapshot(),null));
await t('Import confirmé persistant',async()=>eq((await db.commit(f,null)).current,f));
await t('Réimport identique sans doublon',async()=>{const s=await db.commit(f,f.hash);eq(s.current,f);eq(s.previous,null);});
await t('Transaction annulée préserve la base',async()=>{await reject(()=>db.commit(g,f.hash,true));eq((await db.snapshot()).current,f);});
await t('Import version 2 conserve version 1',async()=>{const s=await db.commit(g,f.hash);eq(s.current,g);eq(s.previous,f);});
await t('Aperçu obsolète refusé',()=>reject(()=>db.commit(f,f.hash)));
await t('Réimport ancienne version conserve version 2',async()=>{const s=await db.commit(f,g.hash);eq(s.current,f);eq(s.previous,g);});
}finally{await db.erase();}}
return out;}
