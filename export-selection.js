export const arabicaCultivars=['SL28','SL34','Ruiru 11','Batian'];
export const coffeeGrades={Arabica:['AA','AB','PB','C','TT','T','E','UG1','UG2','UG3','MH','ML'],Robusta:['Screen 18','Screen 16','Screen 14','Screen 12']};
export function normalizeCoffeeSelection({species='',variety='',grade=''}={}){
 const validSpecies=Object.hasOwn(coffeeGrades,species)?species:'';
 return {species:validSpecies,variety:validSpecies==='Arabica'&&[...arabicaCultivars,'Please advise'].includes(variety)?variety:'',grade:coffeeGrades[validSpecies]?.includes(grade)?grade:''};
}
export function syncCoffeeSelection(form){
 const fields=form.elements, state=normalizeCoffeeSelection({species:fields.species.value,variety:fields.variety.value,grade:fields.grade.value});
 fields.variety.disabled=state.species!=='Arabica';fields.variety.required=state.species==='Arabica';fields.variety.value=state.variety;
 fields.grade.innerHTML='<option value="">Please select</option>'+(coffeeGrades[state.species]||[]).map(value=>`<option>${value}</option>`).join('');
 fields.grade.disabled=!state.species;fields.grade.value=state.grade;
 fields.screen.value=state.species==='Robusta'?state.grade:'';
 form.querySelector('#species-help').textContent=state.species==='Arabica'?'Choose a requested grade. Choose a cultivar or ask us to advise. Availability is confirmed separately.':state.species==='Robusta'?'Choose a requested Robusta screen grade. Arabica cultivars do not apply. Availability is confirmed separately.':'Select a species to see its compatible grades.';
}

export function syncLotReference(form){const known=form.elements.lot_known?.value==='yes',lot=form.elements.lot;if(!lot)return;lot.disabled=!known;lot.required=known;if(!known)lot.value='';const label=form.querySelector('[data-lot-field]');if(label)label.hidden=!known;}
export function exportEnquiryErrors(data){
 const errors={};
 for(const name of ['company','name','email','country','phone','request_type','species','grade','processing','lot_known','quantity','terms','message'])if(!String(data[name]||'').trim())errors[name]='Please complete this field.';
 if(data.species&&!Object.hasOwn(coffeeGrades,data.species))errors.species='Choose Arabica or Robusta.';
 if(data.species==='Arabica'&&![...arabicaCultivars,'Please advise'].includes(data.variety))errors.variety='Choose an Arabica cultivar or Please advise.';
 if(data.species==='Robusta'&&data.variety)errors.variety='Arabica cultivars do not apply to Robusta.';
 if(data.grade&&!coffeeGrades[data.species]?.includes(data.grade))errors.grade='Choose a grade for the selected species.';
 if(data.quantity&&(!Number.isSafeInteger(Number(data.quantity))||Number(data.quantity)<1))errors.quantity='Enter a whole quantity of at least 1 kg.';
 if(data.terms&&!['FOB','EXW','FOT','CIF','To discuss'].includes(data.terms))errors.terms='Choose one of the available trade terms.';
 if(data.processing&&!['Washed','Natural','Honey','Please advise'].includes(data.processing))errors.processing='Choose a processing preference.';
 if(data.lot_known&&!['yes','no'].includes(data.lot_known))errors.lot_known='Choose whether you have a lot reference.';
 if(data.lot_known==='yes'&&!String(data.lot||'').trim())errors.lot='Enter your lot reference.';
 for(const [key,max] of Object.entries({company:160,name:160,email:254,country:100,phone:50,lot:120,message:4000}))if(String(data[key]||'').length>max)errors[key]='Use no more than '+max+' characters.';
 if(data.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))errors.email='Enter a valid email address.';
 return errors;
}
