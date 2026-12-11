// Prototype isolé de contrôle d'assemblage. Ne lance aucune requête.
// Ne transforme jamais une simulation en autorisation d'accès réel.
export function assessNetwork({mode, scenarioOnline, browserOnline, serviceReachable, consent, engineAllows} = {}) {
  const tri = v => v === true || v === false || v === null;
  if (mode !== 'simulation' || typeof scenarioOnline !== 'boolean' || !tri(browserOnline) || !tri(serviceReachable) || typeof consent !== 'boolean' || typeof engineAllows !== 'boolean') throw new TypeError('Contexte de simulation invalide');
  const simulatedServiceAllowed = scenarioOnline && engineAllows;
  const conditionsWouldPermit = simulatedServiceAllowed && browserOnline === true && serviceReachable === true && consent;
  return Object.freeze({mode, scenarioOnline, browserOnline, serviceReachable, consent, simulatedServiceAllowed, conditionsWouldPermit, realNetworkAllowed:false});
}
