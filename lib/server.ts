import {neon} from "@neondatabase/serverless";
import {createHmac,timingSafeEqual} from "node:crypto";
import {cookies} from "next/headers";
export const db=neon(process.env.DATABASE_URL||"");
let ready:Promise<void>|null=null;
export function schema(){if(!ready)ready=(async()=>{await db.query("CREATE TABLE IF NOT EXISTS batches(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL,start_date date NOT NULL DEFAULT CURRENT_DATE,initial_birds integer NOT NULL,status text NOT NULL DEFAULT 'active',created_at timestamptz NOT NULL DEFAULT now())",[]);await db.query("CREATE TABLE IF NOT EXISTS events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),batch_id uuid NOT NULL REFERENCES batches(id),type text NOT NULL,quantity numeric,unit text,amount numeric,payment_received numeric,occurred_at date NOT NULL,description text NOT NULL,notes text,created_at timestamptz NOT NULL DEFAULT now())",[]);await db.query("CREATE INDEX IF NOT EXISTS events_batch_date_idx ON events(batch_id,occurred_at DESC)",[]);})().catch(e=>{ready=null;throw e;});return ready;}
const COOKIE="flock_session";
function sign(s:string){const key=process.env.FLOCK_SESSION_SECRET||"";if(key.length<32)throw Error("FLOCK_SESSION_SECRET must be at least 32 characters");return createHmac("sha256",key).update(s).digest("hex");}
export function newSession(){const p="owner:"+String(Date.now()+2592000000);return p+"."+sign(p);}
export async function isOwner(){const c=await cookies();const t=c.get(COOKIE)?.value||"",i=t.lastIndexOf(".");if(i<1)return false;const p=t.slice(0,i),s=t.slice(i+1);try{if(!timingSafeEqual(Buffer.from(s),Buffer.from(sign(p))))return false;}catch{return false;}return p.startsWith("owner:")&&Number(p.slice(6))>Date.now();}
export {COOKIE};
