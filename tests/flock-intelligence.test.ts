import {test} from "node:test";
import assert from "node:assert/strict";
import {parseFlockEntry} from "../lib/flock-intelligence.ts";

test("splits a multi-event farm update",()=>{
  const result=parseFlockEntry("Bought 4 bags of feed for 320k and 2 birds died");
  assert.equal(result.events.length,2);
  assert.equal(result.events[0].type,"feed_purchase");
  assert.equal(result.events[0].amount,320000);
  assert.equal(result.events[1].type,"mortality");
  assert.equal(result.events[1].quantity,2);
});

test("does not assume sale cash was received",()=>{
  const result=parseFlockEntry("Sold three chickens for 75k");
  assert.equal(result.events.length,1);
  assert.equal(result.events[0].type,"bird_sale");
  assert.equal(result.events[0].quantity,3);
  assert.equal(result.events[0].amount,75000);
  assert.equal(result.events[0].payment_received,null);
});

test("extracts partial sale payment separately",()=>{
  const result=parseFlockEntry("Sold 3 chickens for 75k received 50k");
  assert.equal(result.events[0].amount,75000);
  assert.equal(result.events[0].payment_received,50000);
});

test("recognises local shorthand and vaccination spend",()=>{
  const result=parseFlockEntry("vaccination paid 5k");
  assert.equal(result.events[0].type,"vaccination");
  assert.equal(result.events[0].amount,5000);
  assert.equal(result.events[0].payment_received,5000);
});

test("separates feed purchase from feed usage",()=>{
  const result=parseFlockEntry("Bought 200 chicks for 1.2m. Used 2 bags of feed");
  assert.equal(result.events.length,2);
  assert.equal(result.events[0].type,"chick_purchase");
  assert.equal(result.events[0].amount,1200000);
  assert.equal(result.events[1].type,"feed_used");
  assert.equal(result.events[1].amount,null);
});

test("returns unmatched language instead of inventing a record",()=>{
  const result=parseFlockEntry("The birds look weak and are not eating well");
  assert.equal(result.events.length,0);
  assert.equal(result.unmatched.length,1);
});

test("records explicit non-payment as zero rather than unknown",()=>{
  const result=parseFlockEntry("Sold 3 chickens for 75k, no payment yet");
  assert.equal(result.events[0].amount,75000);
  assert.equal(result.events[0].payment_received,0);
});

test("FlockTiny classifies an unfamiliar mortality phrase and extracts count",()=>{
  const result=parseFlockEntry("we lost six young birds overnight");
  assert.equal(result.source,"flock-tiny");
  assert.equal(result.events[0].type,"mortality");
  assert.equal(result.events[0].quantity,6);
});

test("FlockTiny classifies informal labour wording and captures UGX amount",()=>{
  const result=parseFlockEntry("paid the person helping at the farm 30k");
  assert.equal(result.events[0].type,"labour");
  assert.equal(result.events[0].amount,30000);
});

test("FlockTiny recognises informal feed purchase wording",()=>{
  const result=parseFlockEntry("brought home four sacks of growers feed for 180k");
  assert.equal(result.events[0].type,"feed_purchase");
  assert.equal(result.events[0].quantity,4);
  assert.equal(result.events[0].amount,180000);
});

test("FlockTiny distinguishes manure income from bird sales",()=>{
  const result=parseFlockEntry("we received 40k from manure sales");
  assert.equal(result.events[0].type,"other_income");
  assert.equal(result.events[0].amount,40000);
  assert.equal(result.events[0].payment_received,40000);
});

test("FlockTiny extracts feed quantity after a money amount",()=>{
  const result=parseFlockEntry("paid 180k for four sacks of growers feed");
  assert.equal(result.events[0]?.type,"feed_purchase");
  assert.equal(result.events[0]?.quantity,4);
  assert.equal(result.events[0]?.amount,180000);
});

test("FlockTiny does not read a bird count as the sale amount",()=>{
  const result=parseFlockEntry("the market buyer owes 50k for 3 chickens");
  assert.equal(result.events[0]?.type,"bird_sale");
  assert.equal(result.events[0]?.quantity,3);
  assert.equal(result.events[0]?.amount,50000);
});

test("marks a buyer-owes sale as explicitly unpaid",()=>{
  const result=parseFlockEntry("sold 3 chickens for 50k, buyer owes");
  assert.equal(result.events[0]?.amount,50000);
  assert.equal(result.events[0]?.payment_received,0);
});

test("marks an informal credit sale as explicitly unpaid",()=>{
  const result=parseFlockEntry("the market buyer owes 50k for 3 chickens");
  assert.equal(result.events[0]?.amount,50000);
  assert.equal(result.events[0]?.payment_received,0);
});
