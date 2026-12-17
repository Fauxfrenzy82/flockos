# FlockTiny

FlockTiny is a small, Flock OS-specific text classifier trained from scratch. It is not a general-purpose language model and does not generate accounting values.

## Runtime

- Architecture: token embedding (16 dimensions), mean pooling, 24-unit ReLU hidden layer, 19-way classifier.
- Parameters: 4,019.
- Quantization: signed int8 weights with per-tensor scales.
- Artifact: `lib/flock-tiny-model.json`.
- Runtime: `lib/flock-tiny.ts`, loaded inside the Next.js server process.
- External inference service, model API key, GPU, and keep-alive worker: not required.

FlockTiny classifies unfamiliar farm phrases into an event category or `unknown`. The deterministic parser extracts quantities, units, dates, and money separately. Server-side validation checks the draft; the farmer reviews and confirms it. The model never calculates flock balances, feed costs, cash, or profit.

## Train

Training requires Python 3, PyTorch, and NumPy:

```bash
python -m pip install torch numpy
python model/train.py --output lib/flock-tiny-model.json
```

The training script now holds out entire phrase templates per class for validation, rather than randomly splitting near-duplicate sentences. This reduces template leakage but is still only a synthetic test: it does not measure accuracy on real Ugandan farm entries.

The checked-in artifact's old random-split score was removed because it was not a reliable metric. Retrain the artifact to produce the new held-out-template metric. Never advertise that synthetic metric as real-world accuracy.

## First held-out-template evaluation

A fresh CPU training run using the revised template-held-out split produced **60.62% overall accuracy** on 3,840 synthetic held-out examples. At the current 0.85 softmax threshold, it accepted 59.53% of examples and was correct on 76.20% of those accepted examples. Several classes performed poorly, including bird additions, equipment, personal consumption, vaccination, and general expenses.

This is not good enough for autonomous record creation. The newly trained evaluation artifact was not promoted over the checked-in model. The checked-in weights have no trustworthy real-world accuracy score. FlockTiny must remain a draft suggestion only, with farmer review and correction, until a real, independently labelled farm dataset demonstrates materially better per-class performance.

## Current limitations

- No real farmer correction dataset has been collected yet.
- Vocabulary and wording coverage are limited; unknown terms map to an unknown token.
- Mean-pooled tokens do not model word order or negation robustly.
- Confidence is a softmax score, not a calibrated probability.
- A high-confidence class can still be wrong; every model-generated draft must remain editable and require explicit confirmation.
- Numeric extraction remains deterministic and must be tested independently of classification.

## Evaluation required before trusting it

Build a manually labelled set of varied, real farm phrases, including local shorthand, mixed-language entries, negations, corrections, partial payments, multiple events, and ambiguous phrases. Keep a farmer-authored holdout set separate from all training templates. Report per-class precision/recall, confusion matrix, unknown rejection rate, and quantity/amount extraction accuracy. Add corrected examples only to the training set, never to the holdout set.
