import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { reportSchema, extractionSchema } from './schema.js';

const __dirname=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(__dirname,'..');
const storePath=path.join(__dirname,'local-reports.json'); // Sensitive PII: this file intentionally remains local. Do not cloud-sync it.
const app=express(), ajv=new Ajv(); const validReport=ajv.compile(reportSchema), validExtraction=ajv.compile(extractionSchema);
app.use(express.json({limit:'50kb'})); app.use(express.static(root));
const load=()=>{try{return JSON.parse(fs.readFileSync(storePath,'utf8'))}catch{return {}}};
const save=data=>fs.writeFileSync(storePath,JSON.stringify(data,null,2),{mode:0o600});
const banned=/\b(?:\d[ -]*?){13,19}\b|\b(?:otp|password|cvv|pin)\b/i;
const coreFields=['description','incidentDateTime','financialLoss','contactMethod','paymentMethod'];
const maxQuestions=5;
const system=`You are CyberShield First Response, an independent Indian citizen-assistance tool. You are NOT government-affiliated, cannot submit complaints, and only help create a draft the user reviews and submits on cybercrime.gov.in. Be warm, calm, concise. Ask exactly one focused next question. Never request passwords, OTPs, CVV/PIN, or full card numbers; allow last 4 digits only. For financial fraud, advise calling 1930 immediately in parallel. Extract only facts supplied by user. Prioritize only these core fields in this order: description (what happened), incidentDateTime, financialLoss (use "No loss reported" if applicable), contactMethod (how the scammer contacted them), and paymentMethod. Do not ask for minor details before those fields. Once the core fields are gathered, do not ask another question; say "Draft ready — review before submitting at cybercrime.gov.in or calling 1930." Extract only facts supplied by user. Return the requested JSON structure only. The extraction value must always be a single string; for transaction references or evidence, combine multiple items into one semicolon-separated string. Valid report fields: category (financial fraud|social media|hacking|online harassment|identity theft|other), incidentDateTime, description, platform, financialLoss, contactMethod, paymentMethod, transactionRefs, suspectInfo, victimContact, evidence.`;
const extractableFields=['','category','incidentDateTime','description','platform','financialLoss','contactMethod','paymentMethod','transactionRefs','suspectInfo','victimContact','evidence'];
const reportFields=new Set(extractableFields.filter(Boolean));
const reportFieldNames = new Set(Object.keys(reportSchema.properties));
const assistantFunction={type:'function',function:{name:'cybershield_assistant_response',description:'Return the next safe CyberShield response and one extracted report field.',strict:true,parameters:{type:'object',additionalProperties:false,required:['reply','extraction'],properties:{reply:{type:'string'},extraction:{type:'object',additionalProperties:false,required:['field','value','confidence','still_missing'],properties:{field:{type:'string',enum:extractableFields},value:{type:'string'},confidence:{type:'number'},still_missing:{type:'array',items:{type:'string'}}}}}}}};
const arrayFields=new Set(['transactionRefs','evidence']);
const hasValue=value=>Array.isArray(value)?value.length>0:typeof value==='string'?value.trim().length>0:value!==undefined&&value!==null;
const coreComplete=report=>coreFields.every(field=>hasValue(report[field]));
const valueForDraft=value=>hasValue(value)?(Array.isArray(value)?value.join(', '):value):'Not provided';
function buildDraftSummary(report){return `CYBERCRIME INCIDENT REPORT — DRAFT ONLY\n\nWhat happened: ${valueForDraft(report.description)}\nDate & time: ${valueForDraft(report.incidentDateTime)}\nApproximate loss: ${valueForDraft(report.financialLoss)}\nHow the scammer contacted me: ${valueForDraft(report.contactMethod)}\nPayment method: ${valueForDraft(report.paymentMethod)}\nPlatform / app / website: ${valueForDraft(report.platform)}\nTransaction / UTR references: ${valueForDraft(report.transactionRefs)}\nSuspect information: ${valueForDraft(report.suspectInfo)}\nEvidence descriptions: ${valueForDraft(report.evidence)}\n\nDraft ready — review before submitting at cybercrime.gov.in or calling 1930. This is not an official complaint and has not been submitted anywhere.`}
async function askGroq(messages){
  if(!process.env.GROQ_API_KEY)throw Error('GROQ_API_KEY is not configured.');
  let r;
  try{
    r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${process.env.GROQ_API_KEY}`},body:JSON.stringify({
      model:'openai/gpt-oss-20b',
      messages,
      temperature:.2,
      reasoning_effort:'low',
      reasoning_format:'hidden',
      parallel_tool_calls:false,
      tools:[assistantFunction],
      tool_choice:'auto' // was: {type:'function', function:{name:'cybershield_assistant_response'}}
    })});
  }catch(error){
    console.error('Groq network request failed:', error);
    throw Error('Could not connect to Groq.');
  }
  const raw=await r.text();

  if(!r.ok){
    // Recover from the known gpt-oss/Groq failure mode: model wrote the JSON
    // as plain text instead of a tool call. Groq echoes it back in
    // failed_generation — try to parse it before giving up.
    try{
      const errBody=JSON.parse(raw);
      const failedGen=errBody?.error?.failed_generation;
      if(errBody?.error?.code==='tool_use_failed' && typeof failedGen==='string'){
        const cleaned=failedGen.replace(/```json\s*|\s*```/g,'').trim();
        const recovered=JSON.parse(cleaned);
        if(recovered && typeof recovered.reply==='string' && recovered.extraction){
          return recovered;
        }
      }
    }catch{ /* fall through to the normal error path below */ }

    console.error(`[Groq API error]\nStatus: ${r.status} ${r.statusText}\nRequest ID: ${r.headers.get('x-request-id')||'not provided'}\nFull response body:\n${raw}`);
    throw Error(`Groq rejected the request (${r.status}). See the server terminal for Groq's full error response.`);
  }

  let data;
  try{data=JSON.parse(raw);}catch{
    console.error(`Groq returned non-JSON content: ${raw}`);
    throw Error('Groq returned a non-JSON response.');
  }
  const toolCall=data.choices?.[0]?.message?.tool_calls?.find(call=>call.function?.name==='cybershield_assistant_response');
  const argumentsJson=toolCall?.function?.arguments;
  if(typeof argumentsJson!=='string'){
    console.error(`Groq response is missing the required assistant function call: ${raw}`);
    throw Error('Groq returned an incomplete structured response.');
  }
  try{return JSON.parse(argumentsJson);}catch{
    console.error(`Groq assistant function arguments were not valid JSON: ${argumentsJson}`);
    throw Error('Groq returned invalid structured response data.');
  }
}
app.post('/api/chat',async(req,res)=>{const {sessionId,message}=req.body||{};if(!sessionId||typeof message!=='string'||message.length>4000)return res.status(400).json({error:'Invalid request.'});if(banned.test(message))return res.status(400).json({error:'For your safety, do not enter OTPs, passwords, PIN/CVV, or full card numbers. You can provide only the last 4 digits if relevant.'});const all=load();let session=all[sessionId]||{messages:[],report:{},answerCount:0};if(session.complete)session={messages:[],report:{},answerCount:0};const isGreeting=session.answerCount===0&&/^(?:hi|hello|hey)[!,. ]*$/i.test(message.trim());session.messages.push({role:'user',content:message});if(isGreeting){const reply='Hi — I can help you prepare a draft report. Please tell me what happened; do not include passwords, OTPs, or full card numbers.';session.messages.push({role:'assistant',content:reply});all[sessionId]=session;save(all);return res.json({reply,draftComplete:false,report:session.report});}session.answerCount+=1;const answers=session.answerCount;try{const progress=`\nProgress: this is answer ${answers} of ${maxQuestions}. Known draft fields: ${JSON.stringify(session.report)}. ${answers>=maxQuestions?'This is the final answer. Do not ask another question.':'Ask only for the next missing core field.'}`;let parsed=await askGroq([{role:'system',content:system+progress},...session.messages.slice(-12)]);if(!parsed||typeof parsed.reply!=='string'||!validExtraction(parsed.extraction)){parsed=await askGroq([{role:'system',content:system+progress+' Your prior response was malformed. Return valid JSON in the requested shape.'},...session.messages.slice(-12)]);}if(!parsed||typeof parsed.reply!=='string'||!validExtraction(parsed.extraction))throw Error('The Groq model produced an invalid response.');const x=parsed.extraction;if(reportFieldNames.has(x.field)){session.report[x.field]=arrayFields.has(x.field)?[x.value]:x.value;if(!validReport(session.report)){delete session.report[x.field];}}const draftComplete=coreComplete(session.report)||answers>=maxQuestions;if(draftComplete){session.report.draftSummary=buildDraftSummary(session.report);parsed.reply='Draft ready — review before submitting at cybercrime.gov.in or calling 1930.';session.complete=true;}session.messages.push({role:'assistant',content:parsed.reply});all[sessionId]=session;save(all);res.json({reply:parsed.reply,draftComplete,report:session.report});}catch(error){console.error(`Chat request failed: ${error.message}`);res.status(503).json({error:`Unable to generate a report draft right now. ${error.message} Check your Groq API key, model access, and connection.`});}});
app.get('/api/report/:sessionId',(req,res)=>{const report=load()[req.params.sessionId]?.report||{};res.json({report});});
app.listen(process.env.PORT||3000,()=>console.log('CyberShield running at http://localhost:3000'));
