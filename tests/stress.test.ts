import {test} from "node:test";
import assert from "node:assert/strict";
import {parseFlockEntry} from "../lib/flock-intelligence.ts";
import {summarizeBatch} from "../lib/accounting.ts";

// Deterministic PRNG: the same seed reproduces every failure.
function rng(seed:number){let x=seed>>>0;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}
const random=rng(0xF10C05);
const int=(min:number,max:number)=>min+Math.floor(random()*(max-min+1));
const money=(n:number)=>n>=1000?(n/1000)+"k":String(n);
const cases=[
 (q:number,m:number)=>({text:`bought ${q} chicks for ${money(m)}`,type:"chick_purchase",quantity:q,amount:m}),
 (q:number,m:number)=>({text:`bought ${q} bags of feed for ${money(m)}`,type:"feed_purchase",quantity:q,amount:m,unit:"bags"}),
 (q:number,_m:number)=>({text:`used ${q} bags of feed`,type:"feed_used",quantity:q,amount:null,unit:"bags"}),
 (q:number,_m:number)=>({text:`${q} birds died today`,type:"mortality",quantity:q,amount:null}),
 (q:number,_m:number)=>({text:`ate ${q} chickens`,type:"personal_consumption",quantity:q,amount:null}),
 (q:number,m:number)=>({text:`sold ${q} chickens for ${money(m)}`,type:"bird_sale",quantity:q,amount:m}),
 (q:number,m:number)=>({text:`paid ${money(m)} for vaccination`,type:"vaccination",quantity:null,amount:m}),
 (q:number,m:number)=>({text:`paid ${money(m)} for labour`,type:"labour",quantity:null,amount:m})
];

test("stress: 100,000 generated farmer entries preserve event type, quantity and amount",()=>{
 let checked=0;
 for(let i=0;i<100_000;i++){
  const q=int(1,500),m=int(1_000,2_000_000),spec=cases[i%cases.length](q,m);
  const parsed=parseFlockEntry(spec.text);
  assert.equal(parsed.events.length,1,`case ${i}: ${spec.text}`);
  const event=parsed.events[0];
  assert.equal(event.type,spec.type,`case ${i}: ${spec.text}`);
  assert.equal(event.quantity,spec.quantity,`case ${i}: ${spec.text}`);
  assert.equal(event.amount,spec.amount,`case ${i}: ${spec.text}`);
  if("unit" in spec)assert.equal(event.unit,spec.unit,`case ${i}: ${spec.text}`);
  checked++;
 }
 assert.equal(checked,100_000);
});

test("stress: 10,000 generated ledgers preserve bird, sales and payment identities",()=>{
 for(let i=0;i<10_000;i++){
  const opening=int(50,1000),purchased=int(1,500),added=int(0,100);
  const deaths=int(0,Math.min(20,opening)),sold=int(0,Math.min(20,opening+ purchased+added-deaths));
  const consumed=int(0,Math.min(5,opening+purchased+added-deaths-sold));
  const saleValue=int(100_000,5_000_000),received=int(0,saleValue);
  const feedBought=int(10,100),feedUsed=int(0,feedBought),feedCost=int(50_000,1_000_000);
  const events=[
   {type:"chick_purchase",quantity:purchased,unit:"birds",amount:feedCost,payment_received:feedCost,occurred_at:"2026-01-01"},
   {type:"birds_added",quantity:added,unit:"birds",amount:0,payment_received:0,occurred_at:"2026-01-01"},
   {type:"mortality",quantity:deaths,unit:"birds",amount:null,occurred_at:"2026-01-02"},
   {type:"bird_sale",quantity:sold,unit:"birds",amount:saleValue,payment_received:received,occurred_at:"2026-01-03"},
   {type:"personal_consumption",quantity:consumed,unit:"birds",amount:null,occurred_at:"2026-01-04"},
   {type:"feed_purchase",quantity:feedBought,unit:"bags",amount:feedCost,payment_received:feedCost,occurred_at:"2026-01-01"},
   {type:"feed_used",quantity:feedUsed,unit:"bags",amount:null,occurred_at:"2026-01-02"}
  ];
  const s=summarizeBatch(opening,events,opening*1000);
  assert.equal(s.birds_remaining,opening+purchased+added-deaths-sold-consumed);
  assert.equal(s.sales_value,saleValue);
  assert.equal(s.cash_received,received);
  assert.equal(s.receivable,saleValue-received);
  assert.equal(s.feed_inventory[0].onHand,feedBought-feedUsed);
  assert.ok(s.birds_remaining>=0);
  assert.ok(s.feed_inventory.every(x=>x.onHand>=0));
 }
});

test("stress: model never becomes the source of arithmetic truth",()=>{
 for(let i=0;i<10_000;i++){
  const q=int(1,200),m=int(1_000,1_000_000);
  const parsed=parseFlockEntry(`sold ${q} chickens for ${money(m)}`);
  assert.equal(parsed.events[0].quantity,q);
  assert.equal(parsed.events[0].amount,m);
  assert.equal(parsed.events[0].payment_received,null);
 }
});
