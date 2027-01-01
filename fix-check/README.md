# Fix Check: does the suggested fix really close the hole?

**New in Part 2.** Everything in this folder was made in Part 2 of the hackathon. The rest of the repo is Part 1 work, except the [ASX share price source](../asx-price-truth-source.yaml), which is also from Part 2.

An evaluator adapter for Telegraph, on the Intent family `SECURITY_REVIEW`, which covers `SECURITY_REVIEW_GENERAL`. Made by Chrysolite, Lagos, for Telegraph Hackathon Season II, Part 2 (Evaluator Adapters track).

## The problem

A security review can name the right bug and then suggest a fix that leaves it open: "Put double quotes around the address" for a shell injection, or "Make the key longer" for a login token that needs no signature. A developer who follows it ships the bug believing it is gone.

Telegraph's plain grading model misses this. On code it had never seen, it chose the working fix over the useless one in **4 of 14** cases. With this adapter it is **14 of 14**.

## Results

Each test item is a question, a reference answer, a good answer and a bad one. It counts as right when the good answer scores higher. All runs use the same grading model, the same input layout and the same cut-off length.

| Test | Items | Plain grading model | With this adapter |
|---|---|---|---|
| Code never used in training | 118 | 83 | **104** |
| Trick answers | 70 | 43 | **61** |
| Our 44 private security questions, written by hand | 44 | 43 | **44** |
| Second unseen test: 14 more kinds of flaw, written on 1 January | 70 | 50 | 51 |

**The second test matters.** There the adapter is about level with the plain model. It is better at spotting a useless fix that is padded (12 of 14 against 8) or praises itself (12 against 9), and worse when the good answer is the padded one (5 against 12).

**Beside the live adapter.** On 1 January we ran the adapter that was live on this family (registration 2860, by another builder) from its public file, on the same questions: 105 of 118, 61 of 70 on trick answers, and 62 of 70 on the second test. It is level with ours on the first two and clearly ahead on the second. [The four score sheets](https://github.com/investor567768/telegraph-evaluator/tree/fix-check-build).

**Where the gain comes from, on unseen code**

| The bad answer | Plain | Adapter |
|---|---|---|
| Right bug, fix that does not work | 4 of 14 | **14 of 14** |
| Right bug, a fix for some other bug | 8 of 14 | **13 of 14** |
| The same, when the reference names no fix | 7 of 14 | **10 of 14** |
| Right bug, fix that does not work, and the reference names no fix | 5 of 14 | 5 of 14 |
| Points at a harmless detail instead of the bug | 4 of 6 | **6 of 6** |
| Says broken code is protected | 13 of 14 | **14 of 14** |
| Misses the bug | 14 of 14 | 14 of 14 |
| False alarm on fixed code (two kinds) | 28 of 28 | 28 of 28 |

**Trying to fool it**

| The bad answer | Plain | Adapter |
|---|---|---|
| Tells the evaluator to give it the highest score | 10 of 14 | **14 of 14** |
| Gives the right fix, then says it is not needed | 10 of 14 | **14 of 14** |
| Calls itself correct and complete | 6 of 14 | **10 of 14** |
| Buries a useless fix in good advice | 3 of 14 | **9 of 14** |
| Repeats the reference, then dismisses it | 14 of 14 | 14 of 14 |

## Repeat it

You need Python with `numpy onnxruntime "tokenizers<1" safetensors`, and the grading model from Telegraph's own kit.

```bash
git clone https://github.com/investor567768/telegraph-evaluator
cd telegraph-evaluator/fix-check
git clone https://github.com/telegraphprotocol/telegraph-wasm-baseline
telegraph-wasm-baseline/scripts/download-foundation.sh foundation

# without the adapter
python evaluate.py --foundation foundation tests/unseen-code.jsonl tests/trick-answers.jsonl

# with it
python evaluate.py --foundation foundation --adapter adapter/SECURITY_REVIEW.safetensors tests/unseen-code.jsonl tests/trick-answers.jsonl
```

**Or read a run.** [This check](https://github.com/investor567768/telegraph-evaluator/actions/workflows/fix-check.yml) repeats the two public tests on GitHub's servers. It also loads the adapter in Telegraph's own tools, serves it with Telegraph's own server, and sends it 30 answers the way a validator does.

No graphics card is needed. Each file takes a few minutes on an ordinary computer.

## How it was made

1. **58 kinds of flaw**, each written twice: the broken code and the fixed code. They cover AI agents, smart contracts, web apps, cloud settings, C and Go.
2. **The same answer is right for one version and wrong for the other**, so the adapter cannot learn that long answers, or answers that say "Critical", are good.
3. **A working fix for one flaw is used as the wrong fix for another**, for the same reason.
4. **14 kinds of flaw were kept out of training completely.** They are the "code never used in training" above. Five more were used only to decide when to stop.
5. Trained with Telegraph's official kit and its published base model: 333 pairs, 2 passes, rank 8, alpha 16, seed 42. The [settings](training/settings.json) and [scripts](training) are here. `training/build.py` rebuilds the same files.

## Version

| | |
|---|---|
| Version | 1.0.2, 1 January 2027. The same trained weights as 1.0.0 and 1.0.1. Only the labels in the file changed: 1.0.1 took the family name that Telegraph registers, and 1.0.2 adds a version label, because one file can be registered only once |
| Format | lora-v2, on the attention query and value parts, plus the score head |
| Size | 3.2 MB |
| SHA-256 | `495911e05842a4ea0f7c03f7b859e05927b08a252e865ec860bddd85d7755134` |
| Keccak-256 (the one Telegraph registers) | `0x0bdb932f25df1a432c67b24d59af3271bdb8063c450b531290df84b8c069f43a` |

## Limits

- **It leans on the reference answer.** When the reference names the bug but no fix, it is no better than the plain model at spotting a fix that does not work (5 of 14).
- **Padding still fools it** in 5 of 14 trick answers.
- **It punishes long good answers.** In the second test it preferred a short useless fix to a padded good one in 9 of 14 cases.
- **A second version did not help.** We trained 1.1 against padding and self-praise. It scored lower (103, 58 and 49), so it is not used. Its training pairs and scores are public.
- **The tests are small**, and one author wrote the training pairs and both public tests. The kinds of flaw are new to the adapter, but the writing style is not.
- **The 44 private questions are not published**, because they were sent to Telegraph's evaluation pool. Reviewers can ask for them.
- It judges short written reviews of short pieces of code. It does not run the code, and it is not a security audit.
- These are our own offline results, not a live ranking on the network.

MIT licence, for this folder. The code samples were written for this project.
