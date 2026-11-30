// FIT sport=2 cycling; sub_sport 5 spin, 6 indoor cycling, 7 road, 58 virtual activity.
export function classifyActivity(messages){
 const sessions=messages.filter(m=>m.global===18);
 const s=sessions[0]?.fields??{},sport=s[5],sub=s[6];
 const result=(type,reason)=>({type,reason,sport,sub});
 if(sessions.length!==1)return result('unknown','ambiguous_sessions');
 if(sport!==2)return result('unknown','not_cycling_or_missing_sport');
 const names=messages.flatMap(m=>m.global===0?[m.fields[8]]:m.global===23?[m.fields[27]]:[]).filter(x=>typeof x==='string');
 const rouvy=names.some(x=>/\brouvy\b/i.test(x));
 if(sub===7)return rouvy?result('unknown','conflicting_metadata'):result('road','fit_road');
 if(sub===58)return result('virtual','fit_virtual');
 if(rouvy&&[null,undefined,0,5,6].includes(sub))return result('virtual','rouvy_name');
 if(sub===5||sub===6)return result('indoor','fit_indoor');
 return result('unknown','insufficient_metadata');
}
