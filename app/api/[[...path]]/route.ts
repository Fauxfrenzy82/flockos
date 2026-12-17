import {NextResponse} from "next/server";
import {db,schema} from "@/lib/server";
import {summarizeBatch} from "@/lib/accounting";
import {interpretFlockEntry} from "@/lib/flock-intelligence";
const allowed=["chick_purchase","birds_added","feed_purchase","feed_used","mortality","bird_sale","personal_consumption","transfer_out","transfer_in","vaccination","medicine","labour","transport","utilities","bedding","equipment","other_expense","other_income"];
const today=()=>new Date().toISOString().slice(0,10);
async function route(req:Request,method:string){const path=new URL(req.url).pathname.split("/").filter(Boolean).slice(1).join("/");
if(path==="interpret"&&method==="POST"){const b=await req.json();if(typeof b.text!=="string"||b.text.trim().length<2||b.text.length>2000)return NextResponse.json({error:"Write an entry up to 2,000 characters."},{status:400});let context:{batchName:string;birdsRemaining:number}|undefined;
if(b.batch_id){
 await schema();
 const rows=await db.query("SELECT b.name,(b.initial_birds+COALESCE(SUM(CASE WHEN e.type IN ('chick_purchase','birds_added','transfer_in') THEN e.quantity ELSE 0 END),0)-COALESCE(SUM(CASE WHEN e.type IN ('mortality','bird_sale','personal_consumption','transfer_out') THEN e.quantity ELSE 0 END),0))::int AS birds_remaining FROM batches b LEFT JOIN events e ON e.batch_id=b.id WHERE b.id=$1 AND b.status='active' GROUP BY b.id",[b.batch_id]);
 if(rows.length)context={batchName:String(rows[0].name),birdsRemaining:Number(rows[0].birds_remaining)};
}
return NextResponse.json(await interpretFlockEntry(b.text.trim(),context));}
await schema();
if(path==="dashboard"&&method==="GET"){
 const batches=await db.query("SELECT * FROM batches ORDER BY created_at DESC");
 const events=await db.query("SELECT e.*,b.name AS batch_name FROM events e JOIN batches b ON b.id=e.batch_id ORDER BY e.occurred_at DESC,e.created_at DESC");
 const enriched=batches.map((b:any)=>{
  const own=events.filter((e:any)=>e.batch_id===b.id);
  return {...b,...summarizeBatch(Number(b.initial_birds),own as any,b.opening_bird_value==null?null:Number(b.opening_bird_value))};
 });
 return NextResponse.json({batches:enriched,events:events.slice(0,200),aiEnabled:!!process.env.FLOCK_MODEL_URL,intelligenceMode:process.env.FLOCK_MODEL_URL?"model":"rules"});
}
if(path==="batches"&&method==="POST"){const b=await req.json(),name=String(b.name||"").trim(),n=Number(b.initial_birds),opening=b.opening_bird_value==null||b.opening_bird_value===""?null:Number(b.opening_bird_value);if(!name||!Number.isInteger(n)||n<0||(opening!==null&&(!Number.isFinite(opening)||opening<0)))return NextResponse.json({error:"Enter a batch name and valid opening bird values."},{status:400});const rows=await db.query("INSERT INTO batches(name,start_date,initial_birds,opening_bird_value) VALUES($1,COALESCE($2::date,CURRENT_DATE),$3,$4) RETURNING *",[name,b.start_date||null,n,opening]);return NextResponse.json({batch:rows[0]},{status:201});}
if(path==="batches"&&method==="PATCH"){
 const b=await req.json();
 if(!b.id||!["active","closed"].includes(b.status))return NextResponse.json({error:"Invalid batch update"},{status:400});
 if(b.status==="closed"){
  const check=await db.query("SELECT (b.initial_birds+COALESCE(SUM(CASE WHEN e.type IN ('chick_purchase','birds_added','transfer_in') THEN e.quantity ELSE 0 END),0)-COALESCE(SUM(CASE WHEN e.type IN ('mortality','bird_sale','personal_consumption','transfer_out') THEN e.quantity ELSE 0 END),0))::int AS remaining FROM batches b LEFT JOIN events e ON e.batch_id=b.id WHERE b.id=$1 GROUP BY b.id",[b.id]);
  if(!check.length||Number(check[0].remaining)!==0)return NextResponse.json({error:"Account for every remaining bird before closing this batch. Record sales, mortality, consumption or transfers first."},{status:409});
 }
 const rows=await db.query("UPDATE batches SET status=$1 WHERE id=$2 RETURNING *",[b.status,b.id]);
 return NextResponse.json({batch:rows[0]||null});
}
if(path==="events"&&method==="POST"){
 const b=await req.json();
 if(!b.batch_id||!Array.isArray(b.events)||!b.events.length||b.events.length>20)return NextResponse.json({error:"Invalid event submission"},{status:400});
 const batch=await db.query("SELECT id FROM batches WHERE id=$1 AND status='active'",[b.batch_id]);
 if(!batch.length)return NextResponse.json({error:"Select an active batch."},{status:400});
 const prepared=[];
 for(const e of b.events){
  if(!allowed.includes(e.type)||!String(e.description||"").trim())return NextResponse.json({error:"Invalid event type or description"},{status:400});
  const q=e.quantity==null||e.quantity===""?null:Number(e.quantity),a=e.amount==null||e.amount===""?null:Number(e.amount),p=e.payment_received==null||e.payment_received===""?null:Number(e.payment_received);
  if([q,a,p].some(v=>v!==null&&(!Number.isFinite(v)||v<0)))return NextResponse.json({error:"Values must be non-negative numbers"},{status:400});
  const quantityRequired=["chick_purchase","birds_added","feed_purchase","feed_used","mortality","bird_sale","personal_consumption","transfer_out","transfer_in"].includes(e.type);
  const amountRequired=["chick_purchase","feed_purchase","bird_sale","vaccination","medicine","labour","transport","utilities","bedding","equipment","other_expense","other_income"].includes(e.type);
  if(quantityRequired&&(q===null||q<=0))return NextResponse.json({error:"Enter a valid quantity before confirming this record."},{status:422});
  if(quantityRequired&&["chick_purchase","birds_added","mortality","bird_sale","personal_consumption","transfer_out","transfer_in"].includes(e.type)&&!Number.isInteger(q))return NextResponse.json({error:"Bird quantities must be whole numbers."},{status:422});
  if(amountRequired&&(a===null||a<=0))return NextResponse.json({error:"Enter the amount before confirming this record."},{status:422});
  if(p!==null&&a!==null&&p>a)return NextResponse.json({error:"Cash paid/received cannot exceed the recorded amount."},{status:422});
  if(e.type==="feed_used"&&(!e.unit||!["kg","kgs","bag","bags"].includes(String(e.unit).toLowerCase())))return NextResponse.json({error:"Feed usage needs a consistent unit (kg or bags)."} ,{status:422});
  let unit=e.unit||null;if(["feed_purchase","feed_used"].includes(e.type)){if(!unit)return NextResponse.json({error:"Feed records need a unit (kg or bags)."} ,{status:422});const u=String(unit).toLowerCase();if(!["kg","kgs","bag","bags"].includes(u))return NextResponse.json({error:"Feed unit must be kg or bags."},{status:422});unit=u.startsWith("bag")?"bags":"kg";}if(["chick_purchase","birds_added","mortality","bird_sale","personal_consumption","transfer_out","transfer_in"].includes(e.type))unit="birds";
  prepared.push({type:e.type,quantity:q,unit,amount:a,payment_received:p,occurred_at:e.occurred_at||today(),description:String(e.description).slice(0,240),notes:e.notes||null});
 }
 const ledger=await db.query("SELECT b.initial_birds,e.type,e.quantity,e.unit FROM batches b LEFT JOIN events e ON e.batch_id=b.id WHERE b.id=$1",[b.batch_id]);
 let birds=Number(ledger[0]?.initial_birds||0);
 const stock=new Map<string,number>();
 const adjustBird=(type:string,n:number)=>{if(type==="chick_purchase"||type==="birds_added"||type==="transfer_in")birds+=n;else if(["mortality","bird_sale","personal_consumption","transfer_out"].includes(type))birds-=n;};
 const unitKey=(u:any)=>String(u||"").toLowerCase().startsWith("bag")?"bags":String(u||"").toLowerCase()==="kgs"?"kg":String(u||"").toLowerCase();
 for(const row of ledger){if(!row.type)continue;const n=Number(row.quantity||0);adjustBird(row.type,n);if(row.type==="feed_purchase"||row.type==="feed_used"){const key=unitKey(row.unit);stock.set(key,(stock.get(key)||0)+(row.type==="feed_purchase"?n:-n));}}
 for(const e of prepared){adjustBird(e.type,Number(e.quantity||0));if(e.type==="feed_purchase"||e.type==="feed_used"){const key=unitKey(e.unit);stock.set(key,(stock.get(key)||0)+(e.type==="feed_purchase"?Number(e.quantity): -Number(e.quantity)));}}
 if(birds<0)return NextResponse.json({error:"This entry would leave the batch with negative birds. Check the opening count and bird movements."},{status:409});
 for(const [unit,quantity] of stock)if(quantity<0)return NextResponse.json({error:"This entry would make "+unit+" feed stock negative. Record a purchase or correct the usage first."},{status:409});
 const saved=await db.query("INSERT INTO events(batch_id,type,quantity,unit,amount,payment_received,occurred_at,description,notes) SELECT $1,x.type,x.quantity,x.unit,x.amount,x.payment_received,COALESCE(x.occurred_at::date,CURRENT_DATE),x.description,x.notes FROM jsonb_to_recordset($2::jsonb) AS x(type text,quantity numeric,unit text,amount numeric,payment_received numeric,occurred_at text,description text,notes text) RETURNING *",[b.batch_id,JSON.stringify(prepared)]);
 return NextResponse.json({saved},{status:201});
}
return NextResponse.json({error:"Not found"},{status:404});}
export async function GET(req:Request){try{return await route(req,"GET");}catch(e:any){return NextResponse.json({error:e.message||"Server error"},{status:500});}}
export async function POST(req:Request){try{return await route(req,"POST");}catch(e:any){return NextResponse.json({error:e.message||"Server error"},{status:500});}}
export async function PATCH(req:Request){try{return await route(req,"PATCH");}catch(e:any){return NextResponse.json({error:e.message||"Server error"},{status:500});}}
