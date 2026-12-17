export type LedgerEvent = {
  type:string; quantity:number|null; unit:string|null; amount:number|null;
  payment_received?:number|null; occurred_at?:string; description?:string;
};
const birdAdds=new Set(["chick_purchase","birds_added","transfer_in"]);
const birdOuts=new Set(["mortality","bird_sale","personal_consumption","transfer_out"]);
const directExpenses=new Set(["vaccination","medicine","labour","transport","utilities","bedding","equipment","other_expense"]);
const incomeTypes=new Set(["bird_sale","other_income"]);
const round=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;

export function summarizeBatch(initialBirds:number, events:LedgerEvent[]) {
  const sum=(fn:(e:LedgerEvent)=>number)=>events.reduce((a,e)=>a+fn(e),0);
  const qty=(e:LedgerEvent)=>Number(e.quantity||0);
  const amount=(e:LedgerEvent)=>Number(e.amount||0);
  const birdPurchases=events.filter(e=>e.type==="chick_purchase"&&qty(e)>0);
  const purchasedBirds=sum(e=>e.type==="chick_purchase"?qty(e):0);
  const addedBirds=sum(e=>e.type==="birds_added"||e.type==="transfer_in"?qty(e):0);
  const deaths=sum(e=>e.type==="mortality"?qty(e):0);
  const soldBirds=sum(e=>e.type==="bird_sale"?qty(e):0);
  const consumedBirds=sum(e=>e.type==="personal_consumption"?qty(e):0);
  const transferredBirds=sum(e=>e.type==="transfer_out"?qty(e):0);
  const birdsRemaining=initialBirds+purchasedBirds+addedBirds-deaths-soldBirds-consumedBirds-transferredBirds;
  const chickCost=sum(e=>e.type==="chick_purchase"?amount(e):0);
  const pricedBirdQty=sum(e=>e.type==="chick_purchase"&&e.amount!=null?qty(e):0);
  const birdUnitCost=pricedBirdQty?chickCost/pricedBirdQty:null;
  const feedPurchases=events.filter(e=>e.type==="feed_purchase"&&e.quantity!=null);
  const feedUses=events.filter(e=>e.type==="feed_used"&&e.quantity!=null);
  const feedUnits=[...new Set([...feedPurchases,...feedUses].map(e=>e.unit||"unspecified"))];
  const feedInventory=feedUnits.map(unit=>{
    const bought=feedPurchases.filter(e=>(e.unit||"unspecified")===unit);
    const used=feedUses.filter(e=>(e.unit||"unspecified")===unit);
    const boughtQty=bought.reduce((a,e)=>a+qty(e),0),usedQty=used.reduce((a,e)=>a+qty(e),0);
    const boughtValue=bought.reduce((a,e)=>a+amount(e),0);
    const unitCost=boughtQty?boughtValue/boughtQty:null;
    return {unit,bought:boughtQty,used:usedQty,onHand:round(boughtQty-usedQty),unitCost:unitCost===null?null:round(unitCost),closingValue:unitCost===null?null:round(Math.max(0,boughtQty-usedQty)*unitCost),consumedValue:unitCost===null?null:round(usedQty*unitCost)};
  });
  const feedConsumedValue=feedInventory.every(x=>x.consumedValue!==null)?round(feedInventory.reduce((a,x)=>a+Number(x.consumedValue),0)):null;
  const feedClosingValue=feedInventory.every(x=>x.closingValue!==null)?round(feedInventory.reduce((a,x)=>a+Number(x.closingValue),0)):null;
  const saleValue=sum(e=>e.type==="bird_sale"?amount(e):0);
  const otherIncome=sum(e=>e.type==="other_income"?amount(e):0);
  const knownCashIn=sum(e=>incomeTypes.has(e.type)&&e.payment_received!=null?Number(e.payment_received):0);
  const receivable=sum(e=>e.type==="bird_sale"&&e.payment_received!=null?Math.max(0,amount(e)-Number(e.payment_received)):0);
  const paymentUnknown=sum(e=>e.type==="bird_sale"&&e.payment_received==null?amount(e):0);
  const operatingExpenses=sum(e=>directExpenses.has(e.type)?amount(e):0);
  const chickCOGS=birdUnitCost===null?null:round(soldBirds*birdUnitCost);
  const mortalityLoss=birdUnitCost===null?null:round(deaths*birdUnitCost);
  const feedCost=feedConsumedValue;
  const expenseCashEvents=events.filter(e=>directExpenses.has(e.type)||e.type==="feed_purchase"||e.type==="chick_purchase");
  const cashOut=expenseCashEvents.reduce((a,e)=>a+(e.payment_received==null?0:Number(e.payment_received)),0);
  const unpaidExpenses=expenseCashEvents.reduce((a,e)=>a+(e.payment_received==null?amount(e):Math.max(0,amount(e)-Number(e.payment_received))),0);
  const economicProfitComplete=birdUnitCost!==null&&feedCost!==null&&initialBirds===0&&addedBirds===0&&birdsRemaining>=0&&feedInventory.every(x=>x.onHand>=0);
  const economicProfit=economicProfitComplete?round(saleValue+otherIncome-Number(chickCOGS)-Number(mortalityLoss)-Number(feedCost)-operatingExpenses):null;
  const retainedBirdValue=birdUnitCost===null||initialBirds>0||addedBirds>0?null:round(Math.max(0,birdsRemaining)*birdUnitCost);
  const inventoryValue=retainedBirdValue===null||feedClosingValue===null?null:round(retainedBirdValue+feedClosingValue);
  const totalExpenses=round(operatingExpenses+(feedCost??0)+(mortalityLoss??0)+(chickCOGS??0));
  return {
    birds_remaining:birdsRemaining,purchased_birds:purchasedBirds,added_birds:addedBirds,deaths,sold_birds:soldBirds,consumed_birds:consumedBirds,transferred_birds:transferredBirds,
    total_expenses:totalExpenses,sales_value:round(saleValue+otherIncome),cash_received:round(knownCashIn),receivable:round(receivable),payment_unknown:round(paymentUnknown),
    cash_paid:round(cashOut),unpaid_expenses:round(unpaidExpenses),net_cash_movement:round(knownCashIn-cashOut),
    feed_inventory:feedInventory,feed_consumed_value:feedCost,feed_closing_value:feedClosingValue,
    chick_cost:round(chickCost),bird_unit_cost:birdUnitCost===null?null:round(birdUnitCost),sold_bird_cost:chickCOGS,mortality_loss:mortalityLoss,
    retained_bird_value:retainedBirdValue,closing_inventory_value:inventoryValue,economic_profit:economicProfit,
    economic_profit_complete:economicProfitComplete,profit_blockers:[
      ...(birdUnitCost===null?["Record priced chick purchases to value birds."]:[]),
      ...(initialBirds>0?["Opening birds need an opening cost valuation before profit can be final."]:[]),
      ...(addedBirds>0?["Added/transferred-in birds need a recorded cost basis before profit can be final."]:[]),
      ...(feedCost===null?["Record feed purchases with quantities and consistent units to value feed used."]:[]),
      ...(birdsRemaining<0?["Bird movements exceed available birds."]:[]),
      ...(feedInventory.some(x=>x.onHand<0)?["Feed usage exceeds purchases for at least one unit."]:[])
    ],
    mortality_rate:initialBirds+purchasedBirds+addedBirds>0?round(deaths/(initialBirds+purchasedBirds+addedBirds)*100):0
  };
}
