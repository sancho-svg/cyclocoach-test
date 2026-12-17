// R21F2: dedicated to one callback document. No logging, caching or redirection.
// The hosting server is asked for the clean document only. Never fetch the
// incoming navigation URL, even as a fallback if the server is unreachable.
const clean=new URL('./retour.html',self.location.href).href;
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('fetch',event=>{
 if(event.request.mode!=='navigate')return;
 const url=new URL(event.request.url);
 if(url.origin+url.pathname!==clean)return;
 event.respondWith((async()=>{
  try{
   const r=await fetch(clean,{redirect:'error',cache:'no-store',credentials:'omit',
    referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
   if(!r.ok||!r.headers.get('content-type')?.startsWith('text/html'))throw Error();
   const html=await r.text();
   if(!html.includes('retour.mjs?v=21f2'))throw Error();
   return new Response(html.replace('<html lang="fr">','<html lang="fr" data-local="r21f2">'),
    {headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
  }catch{
   return new Response("R21F2 · EU · PAGE-INDISPONIBLE · SANS-ECHANGE\nFerme cet onglet sans copier son adresse.",
    {headers:{'Content-Type':'text/plain;charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
  }
 })());
});
