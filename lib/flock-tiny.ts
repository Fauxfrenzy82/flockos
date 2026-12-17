import model from "./flock-tiny-model.json" with { type: "json" };

type Artifact = typeof model;
const artifact = model as Artifact;
let cached: {embedding:number[][];w1:number[][];b1:number[];w2:number[][];b2:number[]}|null=null;

function weights() {
  if(cached) return cached;
  const bytes=Buffer.from(artifact.weights_b64,"base64");
  const values=Array.from(new Int8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength));
  let offset=0;
  const read=(shape:number[],scale:number)=>{
    const count=shape.reduce((a,b)=>a*b,1);
    const out=values.slice(offset,offset+count).map(v=>v*scale);
    offset+=count;
    const rows:number[][]=[];
    for(let i=0;i<shape[0];i++) rows.push(out.slice(i*shape[1],(i+1)*shape[1]));
    return shape.length===1?out:rows;
  };
  cached={
    embedding:read(artifact.shapes[0],artifact.scales[0]) as number[][],
    w1:read(artifact.shapes[1],artifact.scales[1]) as number[][],
    b1:read(artifact.shapes[2],artifact.scales[2]) as number[],
    w2:read(artifact.shapes[3],artifact.scales[3]) as number[][],
    b2:read(artifact.shapes[4],artifact.scales[4]) as number[]
  };
  return cached;
}

export function classifyFlockClause(input:string):{type:string;confidence:number}|null {
  const tokens=input.toLowerCase().match(/[a-z]+|\d+(?:\.\d+)?/g)||[];
  const vocab=artifact.vocab as Record<string,number>;
  const ids=tokens.slice(0,artifact.max_tokens).map(t=>vocab[t]??1).filter(i=>i!==0);
  if(!ids.length) return null;
  const w=weights(),dim=w.embedding[0].length;
  const pooled=Array(dim).fill(0);
  for(const id of ids) for(let j=0;j<dim;j++) pooled[j]+=w.embedding[id][j]/ids.length;
  const hidden=w.b1.map((b,i)=>Math.max(0,b+w.w1[i].reduce((s,v,j)=>s+v*pooled[j],0)));
  const logits=w.b2.map((b,i)=>b+w.w2[i].reduce((s,v,j)=>s+v*hidden[j],0));
  const max=Math.max(...logits),exps=logits.map(v=>Math.exp(v-max)),sum=exps.reduce((a,b)=>a+b,0);
  const index=exps.indexOf(Math.max(...exps)),confidence=exps[index]/sum;
  if(confidence<artifact.confidence_threshold) return null;
  return {type:artifact.labels[index],confidence};
}
