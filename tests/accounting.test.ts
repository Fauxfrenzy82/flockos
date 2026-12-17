import {test} from "node:test";
import assert from "node:assert/strict";
import {summarizeBatch} from "../lib/accounting.ts";

test("values birds and feed inventory without expensing purchases twice",()=>{
 const s=summarizeBatch(0,[
  {type:"chick_purchase",quantity:200,unit:"birds",amount:1000000,payment_received:1000000},
  {type:"feed_purchase",quantity:4,unit:"bags",amount:320000,payment_received:320000},
  {type:"feed_used",quantity:2,unit:"bags",amount:null},
  {type:"mortality",quantity:2,unit:"birds",amount:null},
  {type:"bird_sale",quantity:5,unit:"birds",amount:75000,payment_received:50000},
  {type:"vaccination",quantity:null,unit:null,amount:5000,payment_received:5000}
 ]);
 assert.equal(s.birds_remaining,193);
 assert.equal(s.feed_inventory[0].onHand,2);
 assert.equal(s.feed_consumed_value,160000);
 assert.equal(s.feed_closing_value,160000);
 assert.equal(s.production_cost_pool,1165000);
 assert.equal(s.bird_unit_cost,5825);
 assert.equal(s.sold_bird_cost,29125);
 assert.equal(s.mortality_loss,11650);
 assert.equal(s.retained_bird_value,1124225);
 assert.equal(s.closing_inventory_value,1284225);
 assert.equal(s.average_sale_price,15000);
 assert.equal(s.break_even_sale_price,8155);
 assert.equal(s.feed_per_bird[0].quantityPerBird,0.01);
 assert.equal(s.receivable,25000);
 assert.equal(s.cash_received,50000);
 assert.equal(s.cash_paid,1325000);
 assert.equal(s.economic_profit,34225);
 assert.equal(s.economic_profit_complete,true);
});

test("blocks final profit when valuation inputs are missing",()=>{
 const s=summarizeBatch(50,[]);
 assert.equal(s.economic_profit,null);
 assert.equal(s.economic_profit_complete,false);
 assert.ok(s.profit_blockers.length>=2);
});

test("detects negative bird and feed balances",()=>{
 const s=summarizeBatch(1,[
  {type:"mortality",quantity:2,unit:"birds",amount:null},
  {type:"feed_used",quantity:3,unit:"bags",amount:null},
  {type:"feed_purchase",quantity:1,unit:"bags",amount:80000}
 ]);
 assert.ok(s.profit_blockers.some(x=>x.includes("Bird movements")));
 assert.ok(s.profit_blockers.some(x=>x.includes("Feed usage")));
});

test("values an opening flock when its opening cost is entered",()=>{
 const s=summarizeBatch(50,[
  {type:"feed_purchase",quantity:1,unit:"bags",amount:80000},
  {type:"feed_used",quantity:1,unit:"bags",amount:null}
 ],250000);
 assert.equal(s.birds_remaining,50);
 assert.equal(s.bird_unit_cost,6600);
 assert.equal(s.retained_bird_value,330000);
 assert.equal(s.economic_profit_complete,true);
});

test("values feed usage at the weighted-average cost on each issue date",()=>{
 const s=summarizeBatch(0,[
  {type:"chick_purchase",quantity:10,unit:"birds",amount:100000,occurred_at:"2026-01-01"},
  {type:"feed_purchase",quantity:10,unit:"bags",amount:100000,occurred_at:"2026-01-01"},
  {type:"feed_used",quantity:5,unit:"bags",amount:null,occurred_at:"2026-01-02"},
  {type:"feed_purchase",quantity:10,unit:"bags",amount:200000,occurred_at:"2026-01-03"},
  {type:"feed_used",quantity:5,unit:"bags",amount:null,occurred_at:"2026-01-04"}
 ]);
 assert.equal(s.feed_consumed_value,133333.33);
 assert.equal(s.feed_closing_value,166666.67);
 assert.equal(s.feed_inventory[0].onHand,10);
});

test("feed issue costing is chronological even when dashboard events arrive newest first",()=>{
 const s=summarizeBatch(10,[
  {type:"feed_used",quantity:5,unit:"bags",amount:null,occurred_at:"2026-01-04"},
  {type:"feed_purchase",quantity:10,unit:"bags",amount:200000,occurred_at:"2026-01-03"},
  {type:"feed_used",quantity:5,unit:"bags",amount:null,occurred_at:"2026-01-02"},
  {type:"feed_purchase",quantity:10,unit:"bags",amount:100000,occurred_at:"2026-01-01"}
 ]);
 assert.equal(s.feed_consumed_value,133333.33);
 assert.equal(s.feed_closing_value,166666.67);
});
