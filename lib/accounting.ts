export type LedgerEvent = {
  type:string;
  quantity:number|null;
  unit:string|null;
  amount:number|null;
  payment_received?:number|null;
  occurred_at?:string;
  description?:string;
};

const directExpenses=new Set(["vaccination","medicine","labour","transport","utilities","bedding","equipment","other_expense"]);
const incomeTypes=new Set(["bird_sale","other_income"]);
const round=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;

export function summarizeBatch(initialBirds:number,events:LedgerEvent[],openingBirdValue:number|null=null) {
  const sum=(fn:(e:LedgerEvent)=>number)=>events.reduce((total,event)=>total+fn(event),0);
  const qty=(e:LedgerEvent)=>Number(e.quantity||0);
  const amount=(e:LedgerEvent)=>Number(e.amount||0);

  const purchasedBirds=sum(e=>e.type==="chick_purchase"?qty(e):0);
  const addedBirds=sum(e=>e.type==="birds_added"||e.type==="transfer_in"?qty(e):0);
  const deaths=sum(e=>e.type==="mortality"?qty(e):0);
  const soldBirds=sum(e=>e.type==="bird_sale"?qty(e):0);
  const consumedBirds=sum(e=>e.type==="personal_consumption"?qty(e):0);
  const transferredBirds=sum(e=>e.type==="transfer_out"?qty(e):0);
  const totalAcquiredBirds=initialBirds+purchasedBirds+addedBirds;
  const birdsRemaining=totalAcquiredBirds-deaths-soldBirds-consumedBirds-transferredBirds;

  const addedBirdCost=sum(e=>(e.type==="birds_added"||e.type==="transfer_in")?amount(e):0);
  const pricedAddedQty=sum(e=>(e.type==="birds_added"||e.type==="transfer_in")&&e.amount!=null?qty(e):0);
  const purchasedBirdCost=sum(e=>e.type==="chick_purchase"?amount(e):0);
  const pricedPurchasedQty=sum(e=>e.type==="chick_purchase"&&e.amount!=null?qty(e):0);
  const pricedOpeningQty=openingBirdValue!==null?initialBirds:0;
  const chickCost=round(Number(openingBirdValue||0)+purchasedBirdCost+addedBirdCost);
  const pricedBirdQty=pricedOpeningQty+pricedPurchasedQty+pricedAddedQty;

  const feedPurchases=events.filter(e=>e.type==="feed_purchase"&&e.quantity!=null);
  const feedUses=events.filter(e=>e.type==="feed_used"&&e.quantity!=null);
  const hasFeedRecords=feedPurchases.length+feedUses.length>0;
  const feedUnits=[...new Set([...feedPurchases,...feedUses].map(e=>e.unit||"unspecified"))];
  const chronological=[...events].sort((a,b)=>{
    const dateA=String(a.occurred_at||"");
    const dateB=String(b.occurred_at||"");
    if(dateA!==dateB)return dateA.localeCompare(dateB);
    return String((a as any).created_at||"").localeCompare(String((b as any).created_at||""));
  });
  const feedInventory=feedUnits.map(unit=>{
    let onHand=0,boughtQty=0,usedQty=0,averageCost:number|null=null;
    let valueKnown=true,consumedValue=0,consumptionKnown=true;
    for(const event of chronological){
      if((event.unit||"unspecified")!==unit||event.quantity==null)continue;
      const n=qty(event);
      if(event.type==="feed_purchase"){
        boughtQty+=n;
        if(event.amount==null){
          valueKnown=false;
          averageCost=null;
        }else if(onHand<=0){
          averageCost=amount(event)/n;
          valueKnown=true;
        }else if(valueKnown&&averageCost!==null){
          averageCost=(onHand*averageCost+amount(event))/(onHand+n);
        }else{
          valueKnown=false;
          averageCost=null;
        }
        onHand+=n;
      }else if(event.type==="feed_used"){
        usedQty+=n;
        if(onHand<n||!valueKnown||averageCost===null){
          consumptionKnown=false;
        }else if(consumptionKnown){
          consumedValue+=n*averageCost;
        }
        onHand-=n;
        if(onHand===0&&consumptionKnown){
          averageCost=null;
          valueKnown=true;
        }
      }
    }
    const closingValue=onHand===0?0:(valueKnown&&averageCost!==null?onHand*averageCost:null);
    return {
      unit,bought:boughtQty,used:usedQty,onHand:round(onHand),
      unitCost:averageCost===null?null:round(averageCost),
      closingValue:closingValue===null?null:round(closingValue),
      consumedValue:consumptionKnown?round(consumedValue):null
    };
  });
  const feedConsumedValue=hasFeedRecords&&feedInventory.every(x=>x.consumedValue!==null)
    ?round(feedInventory.reduce((n,x)=>n+Number(x.consumedValue),0)):null;
  const feedClosingValue=hasFeedRecords&&feedInventory.every(x=>x.closingValue!==null)
    ?round(feedInventory.reduce((n,x)=>n+Number(x.closingValue),0)):null;

  const saleValue=sum(e=>e.type==="bird_sale"?amount(e):0);
  const otherIncome=sum(e=>e.type==="other_income"?amount(e):0);
  const cashReceived=sum(e=>incomeTypes.has(e.type)&&e.payment_received!=null?Number(e.payment_received):0);
  const receivable=sum(e=>incomeTypes.has(e.type)&&e.payment_received!=null?Math.max(0,amount(e)-Number(e.payment_received)):0);
  const paymentUnknown=sum(e=>incomeTypes.has(e.type)&&e.payment_received==null?amount(e):0);
  const operatingExpenses=sum(e=>directExpenses.has(e.type)?amount(e):0);

  const productionCostPool=feedConsumedValue===null?null:round(chickCost+feedConsumedValue+operatingExpenses);
  const birdUnitCost=productionCostPool!==null&&totalAcquiredBirds>0&&pricedBirdQty===totalAcquiredBirds
    ?productionCostPool/totalAcquiredBirds:null;
  const soldBirdCost=birdUnitCost===null?null:round(soldBirds*birdUnitCost);
  const mortalityLoss=birdUnitCost===null?null:round(deaths*birdUnitCost);
  const retainedBirdValue=birdUnitCost===null?null:round(Math.max(0,birdsRemaining)*birdUnitCost);
  const personalConsumptionValue=birdUnitCost===null?null:round(consumedBirds*birdUnitCost);
  const transferredOutValue=birdUnitCost===null?null:round(transferredBirds*birdUnitCost);
  const economicProfitComplete=birdUnitCost!==null&&feedConsumedValue!==null&&feedClosingValue!==null&&birdsRemaining>=0&&feedInventory.every(x=>x.onHand>=0);
  const economicProfit=economicProfitComplete
    ?round(saleValue+otherIncome-Number(soldBirdCost)-Number(mortalityLoss)):null;

  const expenseCashEvents=events.filter(e=>directExpenses.has(e.type)||e.type==="feed_purchase"||e.type==="chick_purchase"||e.type==="birds_added"||e.type==="transfer_in");
  const cashPaid=expenseCashEvents.reduce((n,e)=>n+(e.payment_received==null?0:Number(e.payment_received)),0);
  const unpaidExpenses=expenseCashEvents.reduce((n,e)=>n+(e.payment_received==null?amount(e):Math.max(0,amount(e)-Number(e.payment_received))),0);
  const averageSalePrice=soldBirds?round(saleValue/soldBirds):null;
  const breakEvenSalePrice=soldBirds&&soldBirdCost!==null&&mortalityLoss!==null
    ?round((soldBirdCost+mortalityLoss)/soldBirds):null;
  const feedPerBird=totalAcquiredBirds>0
    ?feedInventory.map(x=>({unit:x.unit,quantityPerBird:round(x.used/totalAcquiredBirds)})):[];
  const closingInventoryValue=retainedBirdValue===null||feedClosingValue===null
    ?null:round(retainedBirdValue+feedClosingValue);
  const recognisedCosts=soldBirdCost===null||mortalityLoss===null
    ?round(operatingExpenses+(feedConsumedValue??0)):round(soldBirdCost+mortalityLoss);

  const profitBlockers=[
    ...(totalAcquiredBirds===0?["Record opening birds or chick purchases before valuing the batch."]:[]),
    ...(pricedBirdQty!==totalAcquiredBirds?["Opening birds and every purchase/addition need a recorded cost basis."]:[]),
    ...(!hasFeedRecords?["Record feed purchases and feed usage to value feed consumption and closing stock."]:[]),
    ...(feedConsumedValue===null&&hasFeedRecords?["Feed usage cannot be valued until purchases exist in matching units."]:[]),
    ...(birdsRemaining<0?["Bird movements exceed available birds."]:[]),
    ...(feedInventory.some(x=>x.onHand<0)?["Feed usage exceeds purchases for at least one unit."]:[])
  ];

  return {
    birds_remaining:birdsRemaining,purchased_birds:purchasedBirds,added_birds:addedBirds,
    deaths,sold_birds:soldBirds,consumed_birds:consumedBirds,transferred_birds:transferredBirds,
    total_expenses:recognisedCosts,sales_value:round(saleValue+otherIncome),
    cash_received:round(cashReceived),receivable:round(receivable),payment_unknown:round(paymentUnknown),
    cash_paid:round(cashPaid),unpaid_expenses:round(unpaidExpenses),
    net_cash_movement:round(cashReceived-cashPaid),
    feed_inventory:feedInventory,feed_consumed_value:feedConsumedValue,feed_closing_value:feedClosingValue,
    chick_cost:round(chickCost),production_cost_pool:productionCostPool,
    bird_unit_cost:birdUnitCost===null?null:round(birdUnitCost),
    sold_bird_cost:soldBirdCost,mortality_loss:mortalityLoss,
    retained_bird_value:retainedBirdValue,personal_consumption_value:personalConsumptionValue,
    transferred_out_value:transferredOutValue,closing_inventory_value:closingInventoryValue,
    economic_profit:economicProfit,economic_profit_complete:economicProfitComplete,
    average_sale_price:averageSalePrice,break_even_sale_price:breakEvenSalePrice,
    feed_per_bird:feedPerBird,profit_blockers:profitBlockers,
    mortality_rate:totalAcquiredBirds>0?round(deaths/totalAcquiredBirds*100):0
  };
}
