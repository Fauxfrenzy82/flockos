# FlockTiny — Flock OS's own micro-model

FlockTiny is a deliberately narrow, locally hosted phrase classifier for broiler-farm event language. It is trained from scratch (embedding-average neural classifier: 16-dimensional token embeddings, 24 hidden units, 19 event/unknown classes; approximately 4,323 parameters).

It is **not** a general-purpose generative language model. It does not calculate accounting, invent quantities, decide cash receipt, or save records. The existing deterministic parser extracts quantities, UGX values, dates and units; FlockTiny only helps classify unfamiliar phrasing into a candidate event type. Low-confidence or unknown language remains unmatched for clarification.

## Why this design
- No paid model API.
- No separate inference server or always-on instance.
- Tiny weights (int8 artifact, typically under 10 KB) can run inside the existing Next.js server process.
- The accounting engine remains deterministic and authoritative.
- No farmer record is saved without the existing explicit confirmation step.

## Train
Python 3.12, PyTorch CPU and NumPy are sufficient:

```bash
pip install torch numpy
python model/train.py --output lib/flock-tiny-model.json
```

The training set is synthetic template data. A high synthetic validation score is not evidence of real-world accuracy. Before production reliance, evaluate against real farmer phrases and corrected interpretations, split by phrase pattern and farmer rather than random template rows.

## Improve it
Add consented, de-identified farmer corrections to a reviewed training set, then retrain. Never train directly on unreviewed or financially sensitive records. Keep a held-out Ugandan broiler-farm test set that is not generated from the training templates.
