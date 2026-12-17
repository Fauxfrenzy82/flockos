import { classifyFlockClause } from "./flock-tiny.ts";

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
  a:1, an:1, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, fifteen:15, twenty:20,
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
  if (sale) return {type:"bird_sale",quantity:numberOf(sale[1]),unit:"birds",amount:moneyOf(sale[2]||""),payment_received:/no payment|not paid|unpaid|no cash|nothing received|not received|owes|owing|on credit|pay later|to pay later/i.test(s)?0:moneyOf(sale[3]||""),occurred_at:date,description:"Sold "+numberOf(sale[1])+" birds",missing:sale[2]?[]:["amount"]};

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
  const countToken="(\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)";
  const feedCount=part.toLowerCase().match(new RegExp("\\b"+countToken+"\\s*(bags?|sacks?|kg|kgs|kilos?|kilograms?)\\b","i"));
  const birdCount=part.toLowerCase().match(new RegExp("\\b"+countToken+"\\s+(?:(?:young|new|day[- ]old|broiler)\\s+){0,3}(birds?|chicks?|chickens?|broilers?)\\b","i"));
  const qtyMatch=(type==="feed_purchase"||type==="feed_used")?feedCount:birdCount;
  const quantity=quantityTypes.includes(type)&&qtyMatch?numberOf(qtyMatch[1]):null;
  const moneyPatternLocal="((?:UGX\\s*)?\\d[\\d,]*(?:\\.\\d+)?\\s*(?:k|thousand|m|million)?)";
  const saleValueMatch=part.match(new RegExp("(?:for|at|costing|worth|cost|sale(?:\\s+of)?|total(?:\\s+of)?)\\s+"+moneyPatternLocal+"(?!\\s*(?:birds?|chickens?|chicks?|broilers?|bags?|sacks?|kg|kilos?)\\b)","i"));
  const amountContext=type==="bird_sale"
    ?saleValueMatch
    :type==="other_income"
      ?part.match(new RegExp("(?:received|earned|of|for)\\s+"+moneyPatternLocal,"i"))
      :part.match(new RegExp("(?:for|at|costing|worth|cost|paid|spent|expense(?:\\s+was)?)\\s+"+moneyPatternLocal,"i"))||part.match(/((?:UGX\\s*)?\\d[\\d,]*(?:\\.\\d+)?\\s*(?:k|thousand|m|million)\\b)/i);
  const contextualAmount=amountContext?moneyOf(amountContext[1]||amountContext[0]):null;
  const suffixMoney=part.match(/(\d+(?:\.\d+)?)\s*(k|thousand|m|million)\b/i);
  const suffixAmount=suffixMoney?Math.round(Number(suffixMoney[1])*(suffixMoney[2].toLowerCase()==="k"||suffixMoney[2].toLowerCase()==="thousand"?1000:1000000)):null;
  const amount=contextualAmount??suffixAmount;
  let payment_received:number|null=null;
  if(type==="bird_sale") {
    const paid=part.match(/(?:received|paid|cash(?: of)?|deposit(?: of)?)\s+((?:ugx\s*)?\d[\d,]*(?:\.\d+)?\s*(?:k|thousand|m|million)?)/i);
    payment_received=/no payment|not paid|unpaid|no cash|nothing received|not received|owes|owing|on credit|pay later|to pay later/i.test(part)?0:paid?moneyOf(paid[1]):null;
  } else if(["chick_purchase","birds_added","transfer_in","feed_purchase","vaccination","medicine","labour","transport","utilities","bedding","equipment","other_expense"].includes(type)) {
    payment_received=/\bpaid\b|\bspent\b/i.test(part)&&amount!==null?amount:null;
  } else if(type==="other_income") {
    payment_received=/\breceived\b|\bpaid\b/i.test(part)&&amount!==null?amount:null;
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

export async function interpretFlockEntry(input:string, context?:{batchName:string;birdsRemaining:number}) {
  void context;
  const parsed=parseFlockEntry(input);
  const clarifications=parsed.unmatched.map(part=>"I could not confidently interpret: "+part+". Please rephrase or enter the activity manually.");
  return {
    ...parsed,
    clarifications,
    notice:parsed.source==="flock-tiny"
      ?"Experimental FlockTiny suggestion + deterministic value extraction · verify the event type, quantity and amount before confirming."
      :"Flock rules engine · review every draft before saving."
  };
}
