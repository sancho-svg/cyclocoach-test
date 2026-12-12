import {createPrescriptionAssembly} from './a22v3--a06--assembly.mjs';
import {createInterconnection} from './a22v3--a06--interconnection.mjs';
import {createReturnPolicy} from './a22v3--a06--return-policy.mjs';
export function createReturnAssembly({navigationDeps,...options}){
 if(options.mode!=='simulation')throw Error('Simulation exclusivement');
 const navigationPolicy=createReturnPolicy({...navigationDeps,createMatcher:options.interconnectionDeps.createMatcher});
 const a=createPrescriptionAssembly({...options,createInterconnection,interconnectionDeps:{...options.interconnectionDeps,navigationPolicy}});
 return Object.freeze({...a,setGuidedProfile(t,input){
  const next=navigationPolicy.prepare(input);
  const id=a.setProfile(t,{mode:input.mode,origin:'fixture-profile',points:input.points});
  navigationPolicy.arm(next,id);a.step(t);return id;
 },get snapshot(){return a.snapshot;}});
}
