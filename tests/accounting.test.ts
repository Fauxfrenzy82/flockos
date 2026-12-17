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
 assert.equal(s.sold_bird_cost,25000);
 assert.equal(s.mortality_loss,10000);
 assert.equal(s.retained_bird_value,965000);
 assert.equal(s.receivable,25000);
 assert.equal(s.cash_received,50000);
 assert.equal(s.cash_paid,1325000);
 assert.equal(s.economic_profit,-125000);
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
