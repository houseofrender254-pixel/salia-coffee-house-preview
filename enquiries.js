import {exportEnquiryErrors,syncLotReference} from './export-selection.js';
import * as auth from './auth-client.js';
export const contactFields=(company=false)=>`${company?'<label class="form-field">Company *<input name="company" autocomplete="organization" maxlength="160" required></label>':''}<label class="form-field">Your name *<input name="name" autocomplete="name" maxlength="160" required></label><label class="form-field">Email *<input type="email" name="email" autocomplete="email" maxlength="254" required></label><label class="form-field">Country *<input name="country" autocomplete="country-name" maxlength="100" required></label><label class="form-field">Phone${company?' *':''}<input type="tel" name="phone" autocomplete="tel" maxlength="50" ${company?'required':''}></label>`;

/**
 * The file field on an enquiry form.
 *
 * A lot sheet, a certificate or a photo — the file is optional, and the
 * enquiry itself never depends on it.
 */
export const attachmentField=()=>`<label class="form-field span-2">Attach a file (optional)<input type="file" name="attachment" accept=".pdf,.png,.jpg,.jpeg,.csv,.txt" aria-describedby="attachment-help"></label><p class="small muted span-2" id="attachment-help">A lot sheet, a certificate or a photo. PDF, image, CSV or text, 10 MB at most.</p>`;

/** The content type of a file, from its name when the browser does not say. */
const MIME_BY_EXTENSION={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',csv:'text/csv',txt:'text/plain'};

function attachmentType(file){
 const extension=(file.name.split('.').pop()??'').toLowerCase();
 return file.type||MIME_BY_EXTENSION[extension]||'';
}

/**
 * Send an enquiry to the SALIA API.
 *
 * Returns false when the API is not deployed on this host, so the caller can
 * fall back to the hosted form service. A rejection from a live API is an
 * error, not a missing endpoint, and is thrown.
 */
async function sendToApi(values,isExport,environment){
 const api=environment.api??auth;
 try{
  const body=isExport?await api.submitGreenCoffeeEnquiry(values):await api.submitEnquiry(values);
  // The body carries the enquiry id, which the attachment needs.
  return body??true;
 }catch(error){
  const status=error?.status;
  if(status===404||status===405||status===501)return false;
  if(error instanceof TypeError)return false;// the API host does not exist
  throw error;
 }
}

/**
 * Attach a file to an enquiry that has just been sent.
 *
 * The bytes go straight to Supabase Storage over a signed URL; the API only
 * checks that the file may be there and records it afterwards.
 */
async function uploadAttachment(file,enquiryId,email,environment){
 const api=environment.api??auth;
 const signed=await api.signUpload({enquiry_id:enquiryId,file_name:file.name,content_type:attachmentType(file),size:file.size,email});
 const response=await fetch(signed.upload.url,{method:'PUT',body:file,headers:{'Content-Type':attachmentType(file)}});
 if(!response.ok)throw new Error('The file was refused.');
 await api.confirmUpload({enquiry_id:enquiryId,path:signed.upload.path,file_name:file.name,content_type:attachmentType(file),size:file.size,email});
}

export async function submitEnquiry(form,environment={}){
 const isExport=form.id==='export-form';
 if(isExport){for(const field of form.elements)field.setCustomValidity?.('');const errors=exportEnquiryErrors(Object.fromEntries(environment.entries??new FormData(form)));for(const [key,error] of Object.entries(errors))form.elements[key]?.setCustomValidity(error);if(Object.keys(errors).length){form.querySelector('.form-status').textContent='Check the highlighted fields before sending.';form.reportValidity();return;}}
 if(!form.reportValidity())return;
 const status=form.querySelector('.form-status'),button=form.querySelector('[type="submit"]');
 button.disabled=true;status.textContent='Sending your enquiry…';
 try{
  const values=Object.fromEntries(environment.entries??new FormData(form));
  // The file is uploaded separately, so it never goes into the enquiry body.
  const file=values.attachment instanceof File?values.attachment:null;
  delete values.attachment;
  const sent=await sendToApi(values,isExport,environment);
  let attachmentFailed=false;
  if(!sent){
   // No API here — fall back to the hosted form service.
   if(!(environment.hostname??location.hostname).endsWith('.netlify.app')){status.textContent='This local preview cannot send enquiries. Please use the published SALIA website. Your details remain in the form.';return;}
   const body=new URLSearchParams(values);
   const res=await(environment.fetch??fetch)('/form-received/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body,signal:AbortSignal.timeout(20000)});
   if(!res.ok)throw new Error('Submission not accepted');
  }else{
   const enquiryId=sent?.enquiry?.id;
   if(file&&enquiryId){
    try{await uploadAttachment(file,enquiryId,values.email,environment);}
    catch{attachmentFailed=true;}
   }
  }
  status.textContent=attachmentFailed
   ?'Your enquiry has been received, but the file could not be attached. Please email the file to us.'
   :'Your enquiry has been received for review. This is not an order or confirmation of availability.';
  form.reset();syncLotReference(form);
  for(const key of ['variety','grade'])if(form.elements[key])form.elements[key].disabled=true;
  const help=form.querySelector('#species-help');if(help)help.textContent='Select a species to see its compatible grades.';
 }catch(error){
  status.textContent=error?.code&&error.code!=='internal'?error.message:'We could not confirm receipt. Your details have been kept here. Please try again; no order or payment has been created.';
 }finally{button.disabled=false;}
}
export function consumerEnquiry(){let selection=[];try{selection=JSON.parse(localStorage.getItem('salia-selection')||'[]');}catch{}return `<section class="content-page"><p class="eyebrow">CONTACT SALIA</p><h1>Let’s talk coffee.</h1><p class="lead">Ask about a coffee, your saved selection or the next stage of your coffee ritual.</p><p>For unroasted coffee, use the <a href="/salia-coffee-house-preview/export">dedicated green-coffee enquiry</a>.</p><form name="coffee-enquiry" data-enquiry><input type="hidden" name="form-name" value="coffee-enquiry"><p hidden><label>Leave empty<input name="bot-field" tabindex="-1" autocomplete="off"></label></p><div class="form-grid">${contactFields()}<label class="form-field span-2">Your enquiry *<textarea name="message" rows="5" maxlength="4000" required></textarea></label><label class="form-field span-2">Saved product selection<textarea name="selection" rows="3" readonly>${(Array.isArray(selection)?selection:[]).map(l=>`${String(l.product).replace(/[^a-z0-9-]/g,'')} / ${String(l.variant).replace(/[^a-z0-9-]/g,'')} × ${Number(l.quantity)||1}`).join('\n')}</textarea></label>${attachmentField()}</div><label class="consent"><input type="checkbox" name="consent" value="Enquiry processing consent" required> I agree that SALIA may use these details to respond. </label><button class="button" type="submit">Send enquiry ↗</button><p class="form-status" role="status"></p></form></section>`;}

if(typeof document!=='undefined')document.addEventListener('input',event=>{if(event.target.closest('#export-form'))event.target.setCustomValidity?.('');});
