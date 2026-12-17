import argparse, collections, json, random, re
from pathlib import Path
import torch
from torch import nn

random.seed(42)
torch.manual_seed(42)

TEMPLATES = {
"chick_purchase":["bought {n} chicks for {money}","purchased {n} day old chicks costing {money}","got {n} new chicks at {money}","we received {n} chicks and paid {money}","bought {n} broiler birds for {money}","added {n} chicks to the flock for {money}"],
"birds_added":["added {n} birds to this batch","brought in {n} extra birds","increased the flock by {n} birds","put {n} more chickens into the batch"],
"feed_purchase":["bought {n} bags of feed for {money}","purchased {n} kg feed costing {money}","got {n} sacks of broiler feed at {money}","feed delivery of {n} bags cost {money}","paid {money} for {n} bags of growers mash","bought {n} bags of starter feed","brought home {n} sacks of growers feed for {money}","feed delivery of {n} sacks arrived at {money}","we stocked {n} bags of mash for {money}"],
"feed_used":["used {n} bags of feed","fed the birds {n} kg of feed","consumed {n} sacks of feed","issued {n} bags from feed store","the flock ate {n} kg feed","the birds consumed {n} kilograms from the store","issued {n} kilograms to the flock","gave the chickens {n} kilos of mash","the flock finished {n} bags"],
"mortality":["{n} chicks died today","lost {n} birds","found {n} dead chickens","{n} birds were dead this morning","mortality of {n} broilers","we lost another {n} chicks","lost {n} young birds overnight","we lost {n} broiler chickens","{n} of the birds died","found {n} carcasses in the poultry house"],
"bird_sale":["sold {n} chickens for {money}","sold {n} broilers and received {money}","customer bought {n} birds at {money}","disposed of {n} birds for {money}","sale of {n} chickens worth {money}","sold {n} birds but payment was {money}","{n} broilers went to the market buyer owes {money}","a customer took {n} chickens and paid {money}","sold off {n} birds at {money}","market sale of {n} birds brought {money}"],
"personal_consumption":["kept {n} birds for home use","we ate {n} chickens","took {n} birds for family","used {n} chickens at home","consumed {n} birds personally","my family took {n} birds for supper","we removed {n} chickens for our own food","used {n} birds for a family meal"],
"transfer_out":["transferred {n} birds out to another farm","gave away {n} chickens","moved {n} birds to another batch","sent {n} broilers away","sent {n} birds to my neighbour","moved {n} chickens into the other batch","gave {n} birds to another farmer","took {n} broilers to the other farm"],
"transfer_in":["received {n} birds from another farm","transferred {n} chickens into this batch","moved {n} birds in from another batch","brought in {n} broilers from elsewhere","moved {n} chickens into batch two","added {n} birds from another flock","another farm sent us {n} birds","we brought {n} chickens from the other batch"],
"vaccination":["paid {money} for vaccination","vaccinated the flock at a cost of {money}","spent {money} on vaccines","bought vaccines for {money}","vaccination expense was {money}"],
"medicine":["spent {money} on medicine","bought drugs for {money}","paid {money} for antibiotics","treated sick birds with medicine costing {money}","medicine expense {money}","spent {money} on chick medicine","paid {money} for chick treatment","bought medicine for young chicks at {money}"],
"labour":["paid workers {money}","labour cost was {money}","spent {money} on farm labour","paid {money} for workers","casual labour expense {money}","paid the person helping at the farm {money}","gave farm workers {money} for their work","wages for the farm assistant were {money}","paid the worker {money}"],
"transport":["paid {money} for transport","delivery transport cost {money}","spent {money} on fuel and transport","transport expense was {money}"],
"utilities":["paid {money} for electricity","water bill was {money}","spent {money} on power","electricity and water cost {money}"],
"bedding":["bought sawdust for {money}","spent {money} on bedding","paid {money} for litter","wood shavings cost {money}","the house needs more wood shavings paid {money}","paid {money} for wood shavings","bought wood chips for poultry bedding at {money}"],
"equipment":["bought drinkers for {money}","purchased feeders costing {money}","equipment expense {money}","paid {money} for farm tools"],
"other_expense":["other farm expense {money}","spent {money} on repairs","paid {money} for miscellaneous costs","farm maintenance cost {money}"],
"other_income":["received other income of {money}","earned {money} from another farm activity","extra income was {money}","someone paid us {money} unrelated to bird sales","we received {money} from manure sales","earned {money} by selling poultry manure"],
"unknown":["the birds look weak and are not eating","the weather is very hot today","please check the farm tomorrow","I think the birds are growing slowly","the water smells strange","what should I do about a sick chicken"]
}
NUMS=["1","2","3","4","5","6","8","10","12","15","20","25","30","40","50","100","200"]
MONEY=["5k","10k","15k","20k","35k","50k","75k","100k","120k","250k","320k","500k","1.2m"]

def tokens(s): return re.findall(r"[a-z]+|\d+(?:\.\d+)?",s.lower())
def build_data():
    train_rows, valid_rows = [], []
    for label, templates in TEMPLATES.items():
        shuffled = list(templates)
        random.shuffle(shuffled)
        cut = max(1, int(len(shuffled) * 0.8))
        train_templates, valid_templates = shuffled[:cut], shuffled[cut:]
        for template, destination in (
            *((t, train_rows) for t in train_templates),
            *((t, valid_rows) for t in valid_templates),
        ):
            for _ in range(120):
                sentence=template.format(n=random.choice(NUMS),money=random.choice(MONEY))
                sentence=random.choice(["","today ","yesterday ","we ","I "])+sentence
                destination.append((sentence,label))
    random.shuffle(train_rows)
    random.shuffle(valid_rows)
    return train_rows, valid_rows

def load_labelled_dataset(path, labels):
    train_rows, valid_rows, holdout_rows = [], [], []
    if not path:
        return train_rows, valid_rows, holdout_rows
    with open(path, encoding="utf-8") as handle:
        for line_number, line in enumerate(handle, 1):
            if not line.strip():
                continue
            row=json.loads(line)
            text=row.get("text")
            label=row.get("label")
            split=row.get("split")
            if not isinstance(text,str) or not text.strip():
                raise ValueError(f"Dataset line {line_number}: text must be non-empty")
            if label not in labels:
                raise ValueError(f"Dataset line {line_number}: unknown label {label!r}")
            if split not in ("train","validation","holdout"):
                raise ValueError(f"Dataset line {line_number}: split must be train, validation or holdout")
            target={"train":train_rows,"validation":valid_rows,"holdout":holdout_rows}[split]
            target.append((text.strip(),label))
    return train_rows, valid_rows, holdout_rows

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--output",default="lib/flock-tiny-model.json")
    ap.add_argument("--dataset",default=None,help="Optional labelled JSONL dataset; holdout rows are never used for training or vocabulary")
    args=ap.parse_args()
    train_rows, valid_rows = build_data()
    real_train, real_valid, real_holdout = load_labelled_dataset(args.dataset, sorted(TEMPLATES))
    train_rows.extend(real_train)
    valid_rows.extend(real_valid)
    counts=collections.Counter(t for s,_ in train_rows for t in tokens(s))
    vocab={"<pad>":0,"<unk>":1}
    for word,count in counts.items():
        if count>=2: vocab[word]=len(vocab)
    labels=sorted(TEMPLATES)
    max_tokens=40
    def encode(s):
        ids=[vocab.get(t,1) for t in tokens(s)][:max_tokens]
        return ids+[0]*(max_tokens-len(ids))
    x_train=torch.tensor([encode(s) for s,_ in train_rows],dtype=torch.long)
    y_train=torch.tensor([labels.index(label) for _,label in train_rows],dtype=torch.long)
    x_valid=torch.tensor([encode(s) for s,_ in valid_rows],dtype=torch.long)
    y_valid=torch.tensor([labels.index(label) for _,label in valid_rows],dtype=torch.long)
    class Tiny(nn.Module):
        def __init__(self):
            super().__init__()
            self.emb=nn.Embedding(len(vocab),16,padding_idx=0)
            self.fc1=nn.Linear(16,24)
            self.fc2=nn.Linear(24,len(labels))
        def forward(self,ids):
            mask=(ids!=0).float().unsqueeze(-1)
            pooled=(self.emb(ids)*mask).sum(1)/mask.sum(1).clamp(min=1)
            return self.fc2(torch.relu(self.fc1(pooled)))
    model=Tiny()
    opt=torch.optim.AdamW(model.parameters(),lr=.003,weight_decay=.0003)
    for _ in range(45):
        model.train()
        for batch in torch.randperm(len(x_train)).split(128):
            opt.zero_grad()
            loss=nn.functional.cross_entropy(model(x_train[batch]),y_train[batch])
            loss.backward(); opt.step()
    model.eval()
    with torch.no_grad():
        accuracy=(model(x_valid).argmax(1)==y_valid).float().mean().item()
        holdout_accuracy=None
        if real_holdout:
            x_holdout=torch.tensor([encode(s) for s,_ in real_holdout],dtype=torch.long)
            y_holdout=torch.tensor([labels.index(label) for _,label in real_holdout],dtype=torch.long)
            holdout_accuracy=(model(x_holdout).argmax(1)==y_holdout).float().mean().item()
    layers=[model.emb.weight.detach().numpy(),model.fc1.weight.detach().numpy(),model.fc1.bias.detach().numpy(),model.fc2.weight.detach().numpy(),model.fc2.bias.detach().numpy()]
    import numpy as np, base64
    blob=b""; scales=[]; shapes=[]
    for layer in layers:
        scale=float(np.max(np.abs(layer)))/127 or 1.0
        q=np.clip(np.round(layer/scale),-127,127).astype(np.int8)
        blob+=q.tobytes(); scales.append(round(scale,8)); shapes.append(list(layer.shape))
    artifact={"version":"flock-tiny-0.1","labels":labels,"vocab":vocab,"shapes":shapes,"scales":scales,"weights_b64":base64.b64encode(blob).decode(),"max_tokens":max_tokens,"confidence_threshold":0.85,"training_examples":len(train_rows),"validation_examples":len(valid_rows),"holdout_examples":len(real_holdout),"validation_split":"held_out_templates_plus_labelled_validation","labelled_holdout_accuracy":round(float(holdout_accuracy),4) if holdout_accuracy is not None else None,"synthetic_validation_accuracy":round(float(accuracy),4)}
    out=Path(args.output); out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(json.dumps(artifact,separators=(",",":")))
    print(json.dumps({"output":str(out),"parameters":sum(p.numel() for p in model.parameters()),"training_examples":len(train_rows),"validation_examples":len(valid_rows),"holdout_examples":len(real_holdout),"labelled_holdout_accuracy":round(float(holdout_accuracy),4) if holdout_accuracy is not None else None,"synthetic_validation_accuracy":round(float(accuracy),4),"artifact_bytes":out.stat().st_size}))

if __name__=="__main__": main()
