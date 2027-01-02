# Judges' guide: Part 2 and Part 1

Telegraph Hackathon Season II. Everything here runs on Telegraph's testnet.

- **[Part 2](#part-2-adapters-and-evaluation-material)**: two scoring adapters and 136 evaluation items.
- **[Part 1](#part-1-five-minute-guide)**: truth sources on 16 Intents.

# Part 2: adapters and evaluation material

## The two adapters

An adapter helps Telegraph tell a good answer from a bad one.

| Adapter | Scores answers about | Registration | Details |
|---|---|---|---|
| **Fix Check** 1.0.2 | Security reviews: is the flaw real, and does the fix work? `SECURITY_REVIEW` | #3544, waiting to be evaluated | [fix-check](fix-check/README.md) |
| **Clock Check** 1.0.0 | Service promises: was the promised level met, and are the numbers right? `SLA_COMPLIANCE` | #3545, waiting to be evaluated | [clock-check](clock-check/README.md) |

**Results on questions they never saw in training**

| Test | Plain grading model | Ours |
|---|---|---|
| Fix Check, first test | 83 of 118 | **104 of 118** |
| Fix Check, second test | 50 of 70 | 51 of 70 |
| Clock Check, right verdict with a slightly wrong figure | 60 of 70 | **70 of 70** |
| Clock Check, seen kinds | 86 of 90 | 89 of 90 |
| Clock Check, new kinds | 90 of 90 | 90 of 90 |

**Where they are weak.** Fix Check barely beats the plain model on the second test, and the adapter that was live on 1 January (#2860, by another builder) did better there, with 62 of 70. Clock Check learned from template questions only. The full limits are on each page.

## Check them yourself

1. **See that the server is up:** open [Fix Check](https://telegraph-evaluator-production.up.railway.app/) or [Clock Check](https://telegraph-evaluator-production.up.railway.app/sla).
2. **See the automatic tests:** open [Actions](https://github.com/investor567768/telegraph-evaluator/actions).
3. **Run the scores again:** the commands are under [Repeat it](clock-check/README.md#repeat-it). Every public test question is in the repository.

## The evaluation material

135 questions, each with a good and a bad answer, and one truth source: 136 items. Anjoman listed all of them as Admitted or Eligible when they were submitted on 1 January 2027.

| Intent | Items |
|---|---|
| `SLA_COMPLIANCE_GENERAL` | 37 |
| `TELEGRAPH_KNOWLEDGE_GENERAL` | 24 |
| `INVOICE_LEDGER_RECONCILE_GENERAL` | 15 |
| `RETURN_POLICY_VERIFY_GENERAL` | 15 |
| `CONTRACT_OBLIGATION_AUDIT_GENERAL` | 12 |
| `CUSTOMER_TICKET_RESOLUTION_GENERAL` | 12 |
| `SECURITY_REVIEW_GENERAL` | 12 |
| `CODE_PATCH_VERIFY_GENERAL` | 8 |
| `STOCK_PRICE_ASX_EQUITY` | 1, the truth source |

The questions are **private**, as Telegraph asks. Judges can see them through the entry form or ask for them. None was used to train either adapter, and none is on a topic that our own miners answer.

## Telegraph's MCP server

On 1 January 2027 we paid for three requests on the adapters' topics. The [notebook](mcp/ask-for-evaluators.ipynb) repeats them.

| Question | Miner | Receipt |
|---|---|---|
| Are the packages behind Fix Check safe to release? | #7775 | `0x236782f7675aac80f60ebc3c86a54a2b92b876cbc6e6381f8defd6df0d6bc573` |
| Is our own evaluator site missing any protection? | #7775 | `0x819e4f06e198b1f6c13e496783003c04766e05c4a137a7f5d29c6ecf963499b3` |
| Did this service keep its uptime promise? | #7115 | `0xe78861da5b7fd18f2f26093bb7bdbca7dcc5068e0b2b0159f3c2d0a65fcafff8` |

A fourth, where Telegraph picks the miner, failed and cost nothing.

## Where to look for each criterion

| Criterion | Points | Where |
|---|---|---|
| Valid measurements, quality discrimination and baseline evidence | 40 | The results above, and each adapter's page |
| Integrity and resistance to manipulation | 20 | [Trick answers](fix-check/tests/trick-answers.jsonl), [small slips](clock-check/tests/small-slips.jsonl), private questions |
| Repeatability and protocol compatibility | 15 | [Actions](https://github.com/investor567768/telegraph-evaluator/actions), Telegraph's own training kit, file hashes on each page |
| Useful coverage and demonstrated improvement | 20 | Two adapters, and material on nine Intents |
| Documentation and integration | 5 | This guide and the two adapter pages |

---

# Part 1: five-minute guide

Track: Evaluators. Network: Telegraph testnet. Everything below can be checked without a wallet or any sign-up, except step 2, which needs a free Anjoman sign-in.

> Demo video (3 min): [on X](https://x.com/kingChrys494/status/2123346766846206144) (19 Nov 2026) · [file in this repo](demo.mp4)
>
> Independent testers and what they changed: [TESTERS.md](TESTERS.md).

## The five steps the organisers ask judges to take
Their words for each step, and where each one is answered here. No wallet or sign-up is needed except for Inspect it.

| Step | What to do | Where |
|---|---|---|
| **Run it** | Enter a new, realistic input | The live site, [telegraph-evaluator.vercel.app](https://telegraph-evaluator.vercel.app): weather for any place on any past day, a CVE number, a US airport, a company website, or a pool and a seller's number on the [seller-check page](https://investor567768.github.io/telegraph-evaluator/seller-check.html). No key is needed. |
| **Check it** | Check that the result is useful and correct | Every answer names the public source it came from and links to it (for example a CVE answer links the NIST page). The seller-check page puts a seller's number next to two independent sources and gives a verdict. The comparisons in steps 3 to 5 show how close the sources are to each other. |
| **Inspect it** | See the real evidence on the network | Step 2: the Anjoman Evaluators page lists each of our submissions as Eligible under the contributor wallet `0x5726…365C`. Screenshots are in this repository if you would rather not sign in. |
| **Break it** | Try a reasonable failure | Step 6 lists the failure cases: a wrong pool or chain, an unknown company and an invalid indicator all return no answer, never a wrong one. Also try a day that has not finished yet, the name "Paris" (it returns the place it used and the other candidates), or a delivery report with an invented CEO (it is held, not paid). |
| **Reproduce it** | Follow the instructions yourself | Steps 3 to 5 below, or run the tests: `git clone https://github.com/investor567768/telegraph-evaluator`, then `npm test` (Node 18 or newer, nothing to install). [TUTORIAL.md](TUTORIAL.md) shows how to add a truth source in 15 minutes. |

## 1. What this is (1 minute)
Nine free, no-key truth sources that give Telegraph reference answers for mandatory Intents used by 10 of the 15 H2 missions. Three live checkers added on 20 to 21 Nov (CVE, weather, airport disruption, see the README) bring the total to 10 Intents covering all 15 of 15 missions, and a B2B identity checker added on 25 Nov makes 11. Two more on 26 to 27 Nov (shipment delay risk, with 20 preference pairs and a live Finnish port-arrivals source, and the delivery checker for task execution quality) make 13. The first nine sources are:
- `LIQUIDITY_DEPTH_VERIFY_GENERAL`: DexScreener and GeckoTerminal, pool liquidity in USD.
- `FX_NOW_EUR`, `FX_NOW_CAD`, `FX_NOW_SEK`: Frankfurter (European Central Bank) and open.er-api, US dollars per one unit of the currency. See [EVIDENCE-fx.md](EVIDENCE-fx.md).
- `MACRO_ECONOMIC_INDICATOR_GENERAL`: IMF DataMapper and World Bank, annual figures in percent. The World Bank series is the one the Intent itself cites for unemployment.
- `CORPORATE_REGISTRY_LOOKUP_GENERAL`: GLEIF, the global Legal Entity Identifier register, searched three ways (legal name, registration number, all names). See [EVIDENCE-corp.md](EVIDENCE-corp.md).

## 2. Confirm they are on the network (1 minute)
1. Sign in at [anjoman.ai](https://anjoman.ai) and open [Evaluators](https://anjoman.ai/dashboard/eval).
2. Select each Intent above. The contributor's submissions are listed under `0x5726…365C`.
3. Expected: liquidity **Eligible · 2**; macro **Eligible · 2**; each FX Intent **Eligible · 2**; corporate registry **Eligible · 3**.

No sign-in? Screenshots: [liquidity](anjoman-liquidity.png), [macro](anjoman-macro.png), [FX](anjoman-fx.png), [company registry](anjoman-corp.png).

## 3. Reproduce the liquidity check (1 minute)
1. Download [liquidity-compare.html](liquidity-compare.html) and open it in Chrome, Edge or Firefox.
2. Click **Run the check**.
3. Expected: 20 pools across 5 chains, median gap about 0.15%, all within 2%. Pools and values change with the market; the agreement should not.

Check one pool by hand (look for `"liquidity":{"usd":`):
```
https://api.dexscreener.com/latest/dex/pairs/ethereum/0x88e6a0c2ddd26feeb64f039a2c41296fcb3f5640
```

## 4. Reproduce the macro check (1 minute)
Needs Python 3 and nothing else (no packages to install, no key). Download [macro-compare.py](macro-compare.py), open a terminal in the same folder, then run:
```
python macro-compare.py 2023
```
Expected: 175 countries in both IMF and World Bank, median gap 0.04 percentage points, 146 within 0.5. The largest gaps (Egypt, Haiti, South Sudan) are explained in [EVIDENCE-macro.md](EVIDENCE-macro.md).

```
python macro-compare.py 2023 unemployment
```
Expected: 102 countries, median gap 0.13 percentage points. Looser by design: the World Bank figure is a modelled ILO estimate, the IMF uses national definitions.

```
python macro-compare.py 2023 gdp
```
Expected: 189 countries, median gap 0.04 percentage points (Nigeria 3.3 vs 3.32).

Check one value by hand (Nigeria 2023 is 24.7 in `values.PCPIPCH.NGA`):
```
https://www.imf.org/external/datamapper/api/v1/PCPIPCH/NGA
```

## 5. Reproduce the company-registry comparison (3 minutes, optional)
1. Download [corp-search-compare.html](corp-search-compare.html) and open it in Chrome, Edge or Firefox.
2. Click **Run comparison (120 lookups)**. It waits between requests to stay under GLEIF's rate limit.
3. Expected: with full legal names, the all-names search (`names`) puts the right company first 18 times out of 20 with none wrong; the legal-name search 15 with 1 wrong; full-text 10 with 8 wrong. Details: [EVIDENCE-corp.md](EVIDENCE-corp.md).

Check one company by hand (Toyota is found only through its English other name):
```
https://api.gleif.org/api/v1/lei-records?filter[entity.names]=Toyota%20Motor%20Corporation&filter[entity.legalAddress.country]=JP&page[size]=1
```

## 6. Failure cases (1 minute)
A wrong input gives no number, never a wrong one:
| Input | Response |
|---|---|
| Liquidity, pool that does not exist | `{"pairs":null}` |
| Liquidity, real pool on the wrong chain | `{"pairs":null}` |
| Liquidity, invalid chain name | HTTP 400 |
| Macro, indicator code that does not exist | No `values` section |
| FX, currency code that does not exist | `not found` / `unsupported-code` |
| Company registry, name not in GLEIF (e.g. "Naspers Limited") | Empty `data` list |

Details: [EVIDENCE.md](EVIDENCE.md#error-cases-tested-15-nov-2026-about-1551-utc), [EVIDENCE-macro.md](EVIDENCE-macro.md#error-cases).

## Where to look for each criterion
Criterion names are the organizers' own wording (Section 6, Evaluators; full text in [CRITERIA.md](CRITERIA.md)).

| Criterion | Points | Where to look |
|---|---|---|
| Measurement validity, quality discrimination, and baseline evidence | 40 (minimum 28) | Independent baseline checks: [EVIDENCE.md](EVIDENCE.md), [EVIDENCE-macro.md](EVIDENCE-macro.md), [EVIDENCE-fx.md](EVIDENCE-fx.md). Disagreements between publishers are named and explained, not hidden. Live seller test: accurate answers, a stale input and a missing answer all told apart. FX live test: a correct 1.10 answer was replaced by Telegraph with 1.00. Company registry: the reference itself was measured (20 companies), found to pick the wrong company for some names, and improved with a tested search change (15 to 18 right, 1 to 0 wrong); a live job then showed a Provider's wrong `registration_id` ([EVIDENCE-corp.md](EVIDENCE-corp.md)). |
| Integrity and robustness | 15 | Free public sources; two independent sources per Intent, because a Provider reading the same site will match one exactly (seen with PREFLIGHT and GeckoTerminal); no keys to leak; failure cases in step 6; a reference that could name the wrong company was found and fixed rather than left in place; data-quality issue in the second macro source flagged in [EVIDENCE-macro.md](EVIDENCE-macro.md). |
| Reproducibility and protocol compatibility | 10 | Miner YAML format; all 9 sources Eligible on Anjoman with no refusals; steps 3, 4 and 5 rerun each check. |
| Useful evaluation coverage and demonstrated improvement | 10 | Sixteen Intents covering all 15 of 15 missions: six uploaded first (liquidity, macro, three FX, company registry, 10 missions), four added 20 to 21 Nov (CVE lookup, vulnerability triage, weather verification, airport disruption) B2B identity enrichment on 25 Nov (plus 4 Eligible preference pairs for it), then shipment delay risk (20 pairs and a live port-arrivals source) and the delivery checker for task execution quality on 26 to 27 Nov; lending rate (Aave v3) and attested reserves (Chainlink Proof of Reserve) on 1 Dec, both Eligible on Anjoman; shelf price (Open Prices) on 2 Dec, Admitted on Anjoman; inflation for 175 countries, unemployment for 102 and GDP growth for 189; companies in 13 countries. Measured improvement of a reference: company registry 15 to 18 of 20 right. Live test of a real seller on 5 chains ([EVIDENCE.md](EVIDENCE.md#live-test-across-five-chains-16-nov-2026)). A Provider shipped three changes after our checks ([TESTERS.md](TESTERS.md)). Ranking improvement not yet measured. |
| Documentation and integration clarity | 5 | This guide, [README.md](README.md), four evidence pages, [TUTORIAL.md](TUTORIAL.md). |
| Organic growth, education, and developer activation | 20 | **Invitation:** tester call with the live [seller-check page](https://investor567768.github.io/telegraph-evaluator/seller-check.html) (18 Nov). **Independent developers acted:** Fexx tested it and filed [issue #1](https://github.com/investor567768/telegraph-evaluator/issues/1), a bug fixed the same day; Chrome (PREFLIGHT) tested it and shipped three changes to his own Provider after our cross-check. Details and links: [TESTERS.md](TESTERS.md). **Updates:** showcase build log, #feedback bug reports, X post, GitHub /progress, listed in the [README](README.md#public-updates-and-community). **Education:** [TUTORIAL.md](TUTORIAL.md). |

Entry requirements (Section 5): the bounties repository is starred by this GitHub account; the network used is stated on every page (testnet).
