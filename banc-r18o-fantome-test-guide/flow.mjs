// R18O : one primary action, or a clear system/progress instruction.
export function nextStep({supported=true,cacheReady=false,cacheBusy=false,online=true,visible=true,busy=false,report=null,candidates=0}={}){
 if(!visible)return {action:null,text:'Reviens sur cet écran pour poursuivre.'};
 if(!supported)return {action:null,text:'Ce navigateur ne permet pas de préparer le test.'};
 if(cacheBusy)return {action:null,text:'Attends la confirmation des ressources. Ne quitte pas cette page.'};
 if(!cacheReady)return online?{action:'prepareOffline',text:'Appuie sur Préparer le démarrage hors connexion.'}:{action:null,text:'Réactive Internet pour préparer les ressources.'};
 if(online)return {action:null,text:'Coupe le Wi-Fi et les données mobiles, puis reste sur cette page.'};
 if(busy)return {action:'cancel',text:'Traitement en cours. Attends la fin ou interromps-le si nécessaire.'};
 if(!report)return {action:'read',text:'Appuie sur Analyser les parcours historiques.'};
 if(report.status==='read-success'&&candidates>0&&!report.originalRecovered&&!report.reviewFailure)return {action:'review',text:'Appuie sur Consulter le tracé original. Le candidat technique est sélectionné automatiquement.'};
 return {action:'export',text:'Appuie sur Exporter le diagnostic. Vérifie le téléchargement avant de réactiver Internet.'};
}
