import { classifyFlockClause } from "./flock-tiny";

export const FLOCK_EVENT_TYPES = [
  "chick_purchase","birds_added","feed_purchase","feed_used","mortality","bird_sale",
  "personal_consumption","transfer_out","transfer_in","vaccination","medicine",
  "labour","transport","utilities","bedding","equipment","other_expense","other_income"
] as const;

export type FlockEventType = typeof FLOCK_EVENT_TYPES[number];
export type FlockDraft = {
  type: FlockEventType;
  quantity: number | null;
  unit: string | null;
  amount: number | null;
  payment_received?: number | null;
  occurred_at: string;
  description: string;
  missing: string[];
};

const numberWords: Record<string, number> = {
  a:1, an:1, one:1, two:2, three:3, four:4, five:5, six:6, seven:7,
  six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, fifteen:15, twenty:20,
  thirty:30, forty:40, fifty:50, hundred:100
};
const numberPattern = "(?:\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)";
const moneyPattern = "(?:UGX\\s*)?\\d[\\d,]*(?:\\.\\d+)?\\s*(?:k|thousand|m|million)?";
const today = () => new Date().toISOString().slice(0,10);

function numberOf(raw: string): number {
  const s = raw.trim().toLowerCase();
  if (numberWords[s] !== undefined) return numberWords[s];
  return Number(s.replace(/,/g,""));
}
function moneyOf(raw: string): number | null {
  if (!raw) return null;
  const s = raw.toLowerCase().replace(/ugx|shs?\.?/g,"").replace(/,/g,"").trim();
  const m = s.match(/(\d+(?:\.\d+)?)\s*(k|thousand|m|million)?/);
  if (!m) return null;
  const factor = m[2] === "k" || m[2] === "thousand" ? 1000 : m[2] === "m" || m[2] === "million" ? 1000000 : 1;
  return Math.round(Number(m[1]) * factor);
}
function eventDate(s: string): string {
  if (/\byesterday\b/.test(s)) return new Date(Date.now()-86400000).toISOString().slice(0,10);
  const explicit = s.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (explicit) return explicit[1];
  return today();
}
function clauses(input: string): string[] {
  const normalized = input.toLowerCase().replace(/\b(shillings?|shs)\b/g,"ugx").trim();
  return normalized
    .replace(/[;\n]+/g,"|")
    .replace(/\.\s+/g,"|")
    .replace(/\s+and\s+(?=(?:\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:birds?|chicks?|chickens?|bags?|kgs?|kg|litres?|crates?)\b)/g,"|")
    .split("|").map(x=>x.trim()).filter(Boolean);
}

function parseClause(s: string): FlockDraft | null {
  const date = eventDate(s);
  const add = s.match(new RegExp("(?:bought|purchased|got|received)\\s+("+numberPattern+")\\s+(?:new\\s+)?(chicks?|birds?|chickens?)(?:\\s+(?:for|at|costing)\\s+("+moneyPattern+"))?"));
  if (add) { const value=moneyOf(add[3]||""); return {type:"chick_purchase",quantity:numberOf(add[1]),unit:"birds",amount:value,payment_received:/\bpaid\b/.test(s)&&value!==null?value:null,occurred_at:date,description:"Bought "+numberOf(add[1])+" chicks",missing:add[3]?[]:["amount"]}; }

  const feedBuy = s.match(new RegExp("(?:bought|purchased|got)\\s+("+numberPattern+")\\s*(bags?|kgs?|kg)\\s+(?:of\\s+)?feed(?:\\s+(?:for|at|costing)\\s+("+moneyPattern+"))?"));
  if (feedBuy) { const value=moneyOf(feedBuy[3]||""); return {type:"feed_purchase",quantity:numberOf(feedBuy[1]),unit:/bag/.test(feedBuy[2])?"bags":"kg",amount:value,payment_received:/\bpaid\b/.test(s)&&value!==null?value:null,occurred_at:date,description:"Bought "+numberOf(feedBuy[1])+" "+feedBuy[2]+" feed",missing:feedBuy[3]?[]:["amount"]}; }

  const feedUse = s.match(new RegExp("(?:used|fed|consumed)\\s+("+numberPattern+")\\s*(bags?|kgs?|kg)\\s+(?:of\\s+)?feed"));
  if (feedUse) return {type:"feed_used",quantity:numberOf(feedUse[1]),unit:/bag/.test(feedUse[2])?"bags":"kg",amount:null,occurred_at:date,description:"Used "+numberOf(feedUse[1])+" "+feedUse[2]+" feed",missing:[]};

  const death = s.match(new RegExp("("+numberPattern+")\\s+(?:birds?|chicks?|chickens?)\\s+(?:died|dead|died today|were dead|found dead)"));
  if (death) return {type:"mortality",quantity:numberOf(death[1]),unit:"birds",amount:null,occurred_at:date,description:"Mortality: "+numberOf(death[1])+" birds",missing:[]};

  const consumed = s.match(new RegExp("(?:ate|eaten|consumed)\\s+("+numberPattern+")\\s+(?:birds?|chickens?)"));
  if (consumed) return {type:"personal_consumption",quantity:numberOf(consumed[1]),unit:"birds",amount:null,occurred_at:date,description:"Personal consumption: "+numberOf(consumed[1])+" birds",missing:[]};

  const sale = s.match(new RegExp("(?:sold|sell)\\s+("+numberPattern+")\\s+(?:birds?|chickens?)?(?:\\s+(?:for|at)\\s+("+moneyPattern+"))?(?:.*?\\b(?:received|got)\\s+("+moneyPattern+"))?"));
  if (sale) return {type:"bird_sale",quantity:numberOf(sale[1]),unit:"birds",amount:moneyOf(sale[2]||""),payment_received:/(?:no payment|not paid|unpaid|no cash|nothing received|not received)/.test(s)?0:moneyOf(sale[3]||""),occurred_at:date,description:"Sold "+numberOf(sale[1])+" birds",missing:sale[2]?[]:["amount"]};

  const personal = s.match(new RegExp("(?:kept|took)\\s+("+numberPattern+")\\s+(?:birds?|chickens?)\\s+(?:for\\s+)?(?:home|personal use)"));
  if (personal) return {type:"personal_consumption",quantity:numberOf(personal[1]),unit:"birds",amount:null,occurred_at:date,description:"Personal consumption: "+numberOf(personal[1])+" birds",missing:[]};

  const transferOut = s.match(new RegExp("(?:transferred|gave)\\s+("+numberPattern+")\\s+(?:birds?|chickens?)\\s+(?:out|away|to)"));
  if (transferOut) return {type:"transfer_out",quantity:numberOf(transferOut[1]),unit:"birds",amount:null,occurred_at:date,description:"Transferred out "+numberOf(transferOut[1])+" birds",missing:[]};
  const transferIn = s.match(new RegExp("(?:transferred|received)\\s+("+numberPattern+")\\s+(?:birds?|chickens?)\\s+(?:in|from)"));
  if (transferIn) return {type:"transfer_in",quantity:numberOf(transferIn[1]),unit:"birds",amount:null,occurred_at:date,description:"Transferred in "+numberOf(transferIn[1])+" birds",missing:[]};

  const expenseWords: Record<string,FlockEventType> = {
    vaccination:"vaccination", vaccine:"vaccination", medicine:"medicine", drugs:"medicine",
    transport:"transport", labour:"labour", labor:"labour", electricity:"utilities",
    power:"utilities", water:"utilities", bedding:"bedding", sawdust:"bedding",
    equipment:"equipment", repairs:"other_expense", feed:"feed_purchase", chicks:"chick_purchase"
  };
  const expense = s.match(new RegExp("(?:paid|spent|cost)\\s+("+moneyPattern+")\\s+(?:for\\s+)?(vaccination|vaccine|medicine|drugs|transport|labour|labor|electricity|power|water|bedding|sawdust|equipment|repairs)")) ||
    s.match(new RegExp("(vaccination|vaccine|medicine|drugs|transport|labour|labor|electricity|power|water|bedding|sawdust|equipment|repairs)\\s+(?:cost|costs|paid|was)\\s+("+moneyPattern+")"));
  if (expense) {
    const reversed = /^(vaccination|vaccine|medicine|drugs|transport|labour|labor|electricity|power|water|bedding|sawdust|equipment|repairs)$/.test(expense[1]);
    const category = reversed ? expense[1] : expense[2];
    const value = reversed ? expense[2] : expense[1];
    const total=moneyOf(value); return {type:expenseWords[category],quantity:null,unit:null,amount:total,payment_received:/\bpaid\b|\bspent\b/.test(s)&&total!==null?total:null,occurred_at:date,description:category+" expense",missing:[]};
  }
  return null;
}

function modelDraft(part:string):FlockDraft|null {
  const prediction=classifyFlockClause(part);
  if(!prediction||prediction.type==="unknown") return null;
  const type=prediction.type as FlockEventType;
  const quantityTypes:FlockEventType[]=["chick_purchase","birds_added","feed_purchase","feed_used","mortality","bird_sale","personal_consumption","transfer_in","transfer_out"];
  const qtyMatch=part.toLowerCase().match(/\\b(\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)\\b/);
  const quantity=quantityTypes.includes(type)&&qtyMatch?numberOf(qtyMatch[1]):null;
  const moneyPatternLocal="((?:UGX\\\\s*)?\\\\d[\\\\d,]*(?:\\\\.\\\\d+)?\\\\s*(?:k|thousand|m|million)?)";
  const amountContext=type==="bird_sale"||type==="chick_purchase"||type==="feed_purchase"||type==="birds_added"||type==="transfer_in"||type==="other_income"
    ?part.match(new RegExp("(?:for|at|costing|worth|cost|of)\\\\s+"+moneyPatternLocal,"i"))
    :part.match(new RegExp("(?:paid|spent|cost|costing|expense(?:\\\\s+was)?)\\\\s+"+moneyPatternLocal,"i"))||part.match(new RegExp("(?:for|at)\\\\s+"+moneyPatternLocal,"i"));
  const amount=amountContext?moneyOf(amountContext[1]):null;
  let payment_received:number|null=null;
  if(type==="bird_sale") {
    const paid=part.match(/(?:received|paid|cash(?: of)?|deposit(?: of)?)\\s+((?:ugx\\s*)?\\d[\\d,]*(?:\\.\\d+)?\\s*(?:k|thousand|m|million)?)/i);
    payment_received=/no payment|not paid|unpaid|no cash|nothing received|not received/i.test(part)?0:paid?moneyOf(paid[1]):null;
  } else if(["chick_purchase","birds_added","transfer_in","feed_purchase","vaccination","medicine","labour","transport","utilities","bedding","equipment","other_expense"].includes(type)) {
    payment_received=/\\bpaid\\b|\\bspent\\b/i.test(part)&&amount!==null?amount:null;
  } else if(type==="other_income") {
    payment_received=/\\breceived\\b|\\bpaid\\b/i.test(part)&&amount!==null?amount:null;
  }
  const unit=type==="feed_purchase"||type==="feed_used"?(/bag|sack/i.test(part)?"bags":/kg|kilo/i.test(part)?"kg":null):quantityTypes.includes(type)?"birds":null;
  const missing:string[]=[];
  if(quantityTypes.includes(type)&&quantity===null) missing.push("quantity");
  if(["chick_purchase","feed_purchase","bird_sale","vaccination","medicine","labour","transport","utilities","bedding","equipment","other_expense","other_income"].includes(type)&&amount===null) missing.push("amount");
  return {type,quantity,unit,amount,payment_received,occurred_at:eventDate(part),description:part.trim(),missing};
}

export function parseFlockEntry(input: string): {events:FlockDraft[]; unmatched:string[]; source:"rules"|"flock-tiny"} {
  const parts = clauses(input);
  const events:FlockDraft[] = [];
  const unmatched:string[] = [];
  let usedModel=false;
  for (const part of parts) {
    const event = parseClause(part);
    if (event) events.push(event);
    else {
      const predicted=modelDraft(part);
      if(predicted) {events.push(predicted);usedModel=true;}
      else unmatched.push(part);
    }
  }
  return {events,unmatched,source:usedModel?"flock-tiny":"rules"};
}

const schema = {
  type:"object",additionalProperties:false,required:["events","clarifications"],
  properties:{
    events:{type:"array",items:{type:"object",additionalProperties:false,required:["type","quantity","unit","amount","payment_received","occurred_at","description","missing"],properties:{
      type:{type:"string",enum:[...FLOCK_EVENT_TYPES]},quantity:{type:["number","null"],minimum:0},unit:{type:["string","null"]},amount:{type:["number","null"],minimum:0},payment_received:{type:["number","null"],minimum:0},occurred_at:{type:"string"},description:{type:"string"},missing:{type:"array",items:{type:"string"}}
    }}},
    clarifications:{type:"array",items:{type:"string"}}
  }
};

export async function interpretFlockEntry(input: string, context?: {batchName:string; birdsRemaining:number}) {
  const parsed = parseFlockEntry(input);
  const modelUrl = process.env.FLOCK_MODEL_URL || "";
  const endpoint = modelUrl.replace(/\/+$/,"");
  const apiKey = process.env.FLOCK_MODEL_API_KEY || "";
  if (modelUrl && !apiKey) return {...parsed,source:"rules" as const,clarifications:["The model endpoint is configured without an API key. Connect it securely before enabling model calls."],notice:"Secure model connection required · deterministic parser remains active."};
  if (!endpoint) return {...parsed,source:"rules" as const,clarifications:parsed.unmatched.length?["I could not confidently interpret: "+parsed.unmatched.join("; ")+". Please rephrase or enter the activity manually."]:[],notice:"Flock rules engine · review every draft before saving."};
  try {
    const r = await fetch(endpoint.endsWith("/chat/completions")?endpoint:endpoint+"/chat/completions",{
      method:"POST",headers:{"Content-Type":"application/json",...(apiKey?{Authorization:"Bearer "+apiKey}:{})},
      body:JSON.stringify({model:process.env.FLOCK_MODEL_NAME||process.env.QWEN_MODEL||"local-flock-model",temperature:0,response_format:{type:"json_schema",json_schema:{name:"flock_entry",strict:true,schema}},messages:[
        {role:"system",content:"You extract broiler-farm events for Uganda. Return only schema-valid JSON. Parse every activity, including several activities in one message. Never calculate accounting totals or infer missing facts. Use UGX integer amounts; k/thousand=1000, m/million=1000000. For sales, amount is total sale value and payment_received is only cash actually received. Feed purchase is an expense; feed usage is not a second expense. Personal consumption is not a sale. Use today's date "+today()+". If a fact is ambiguous, put a question in clarifications and leave the field null. Known event types: "+FLOCK_EVENT_TYPES.join(", ")+". Active batch context: "+(context?JSON.stringify(context):"not supplied")+". Do not assume a proposed sale is valid merely because it was mentioned; if its quantity conflicts with remaining birds, ask for clarification. Deterministic hints already extracted: "+JSON.stringify(parsed.events)},
        {role:"user",content:input}
      ]})
    });
    if(!r.ok) throw new Error("model returned "+r.status);
    const body=await r.json();
    const raw=body.choices?.[0]?.message?.content;
    const result=typeof raw==="string"?JSON.parse(raw):raw;
    if(!result||!Array.isArray(result.events)||!Array.isArray(result.clarifications)) throw new Error("invalid model response");
    const clarifications:string[]=[...result.clarifications];
    const birdTypes=["chick_purchase","birds_added","mortality","bird_sale","personal_consumption","transfer_out","transfer_in"];
    const valid=result.events.filter((e:any)=>{
      if(!FLOCK_EVENT_TYPES.includes(e.type)||typeof e.description!=="string"||!e.description.trim()) return false;
      for(const v of [e.quantity,e.amount,e.payment_received]) if(v!==null&&v!==undefined&&(typeof v!=="number"||!Number.isFinite(v)||v<0)) return false;
      if(e.quantity!==null&&e.quantity!==undefined&&e.quantity===0) return false;
      if(birdTypes.includes(e.type)&&e.quantity!==null&&e.quantity!==undefined&&!Number.isInteger(e.quantity)) return false;
      return true;
    }).map((e:any)=>{
      const amount=e.amount==null?null:Number(e.amount);
      let received=e.payment_received==null?null:Number(e.payment_received);
      if(e.type==="bird_sale"&&received!==null&&amount!==null&&received>amount){
        clarifications.push("Cash received was greater than the sale value; payment received was left blank for correction.");
        received=null;
      }
      const missing=Array.isArray(e.missing)?[...e.missing]:[];
      if(["bird_sale","chick_purchase","feed_purchase","vaccination","medicine","labour","transport","utilities","bedding","equipment","other_expense","other_income"].includes(e.type)&&amount===null&&!missing.includes("amount")) missing.push("amount");
      if(["chick_purchase","birds_added","feed_purchase","feed_used","mortality","bird_sale","personal_consumption","transfer_out","transfer_in"].includes(e.type)&&e.quantity==null&&!missing.includes("quantity")) missing.push("quantity");
      const date=typeof e.occurred_at==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(e.occurred_at)&&!Number.isNaN(Date.parse(e.occurred_at+"T00:00:00Z"))?e.occurred_at:today();
      return {...e,quantity:e.quantity==null?null:Number(e.quantity),amount,payment_received:received,occurred_at:date,missing};
    });
    if(valid.length!==result.events.length) clarifications.push("One or more model suggestions failed Flock's value checks and were excluded. Please re-enter those details.");
    return {events:valid,unmatched:parsed.unmatched,clarifications,source:"model" as const,notice:"Flock intelligence model · validate the editable draft before saving."};
  } catch {
    return {...parsed,source:"rules" as const,clarifications:["The language model was unavailable or returned invalid data. Showing deterministic matches only.",...parsed.unmatched.map(x=>"Please clarify: "+x)],notice:"Rules engine fallback · no model result was trusted."};
  }
}
