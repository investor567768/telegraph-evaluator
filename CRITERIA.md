# Telegraph Hackathon Season II: judging criteria

Source: https://anjoman.ai/dashboard/hackathon/season-2/rules (read 15 Nov 2026; re-check before submitting, the organizers update it).
Deadline: 3 Dec 2026, 23:59 UTC, as extended by the organisers' Discord announcement. The rules page linked below still shows 1 Dec 2026, 23:59 UTC.

## To win
- At least 70/100, AND at least 24/35 on technical quality, AND a working Telegraph purchase.
- Only entries that meet "Every entry must show" are scored.

## Every entry must show
1. Something working (app, callable Provider, or valid Evaluator contribution).
2. A real Telegraph integration, with genuine evidence for every claim.
3. Repeatable results: instructions for new inputs and error cases.
4. Safe handling: permissions, spending limits, error handling, no leaked keys or private data.
5. Accurate claims: say which network; testnet is not production.
6. The bounties repo starred on GitHub.

Apps & Agents also: at least one genuinely autonomous machine-to-machine purchase
through the supported Telegraph flow, then use the intelligence for a meaningful task.

## Scoring: Apps & Agents track (100 points)
| Criterion | Points |
|---|---|
| Technical quality and mainnet readiness (minimum 24) | 35 |
| Commercial viability (clear user, real problem, useful result, sensible costs, believable adoption path) | 25 |
| Organic growth, education, developer activation | 20 |
| Genuine independent adoption and retention | 10 |
| Telegraph integration and usage quality | 5 |
| Reproducibility, demo/tutorial, verifiable proof | 5 |

## Scoring: Evaluators track (100 points)
Source: user screenshot of Section 6, Evaluators tab, 15 Nov 2026.
| Criterion | Points |
|---|---|
| Measurement validity, quality discrimination, and baseline evidence (minimum 28) | 40 |
| Integrity and robustness | 15 |
| Reproducibility and protocol compatibility | 10 |
| Useful evaluation coverage and demonstrated improvement | 10 |
| Documentation and integration clarity | 5 |
| Organic growth, education, and developer activation | 20 |

## Miners/Providers track
Source: user screenshots of Sections 5, 6 and 8 (Miners / Providers tab), 15 Nov 2026.

Track requirement (Section 5): the service must answer real calls for a supported Intent. Judges check
correctness, independently measured quality, uptime, capacity, speed, costs, useful Intent coverage, and whether
it helped H2 mission apps. Each Miner-Intent pair is tested for its task and against same-Intent competition.
Only claim live rankings, routed use or earnings when network records support them. A high-quality new
capability can qualify even if demand for its Intent is still growing.

| Criterion | Points |
|---|---|
| Independently evaluated intelligence quality (minimum 24) | 35 |
| Reliability, availability, and capacity | 15 |
| Verified Intent coverage and application enablement | 10 |
| Verified H2 mission application consumption | 10 |
| Cost, latency, and serving economics | 5 |
| Integration and documentation | 5 |
| Organic growth, education, and developer activation | 20 |

- Coverage (10): useful Miner-Intent capabilities, especially ones the 15 missions need.
- Consumption (10): successful requests the Provider served through Telegraph to registered H2 Apps & Agents
  projects on those missions. 4: a qualifying mission app used it, plus other independent app groups;
  2: repeated, meaningful use; 2: requests went through the ranked-routing path; 2: verifiable delivery and
  spending/payment records.
- Evidence to submit (Section 8): list Miner-Intent pairs; if claiming consumption points, the consuming mission
  apps, independent groups, repeat use, ranked routes and accounting evidence; and which mission-specific tests
  or applications the Provider enables.
- How the consumption points are counted (user screenshots, 15 Nov 2026):
  - App users (up to 4): 1 point for use by a qualifying H2 mission app, including your own team's app; 1 more for
    each of up to three independently operated consuming H2 app groups (the first app counts toward these too if an
    independent group runs it).
  - Repeat use (up to 2): 1 for at least three meaningful, independently verifiable executions with different inputs;
    1 for qualifying use on two different UTC dates.
  - Ranked routing (up to 2): needs verifiable requests through the Intent's ranking and routing policy. Direct
    requests do not earn ranked-routing points.
  - Accounting (up to 2): 1 for a matched request-to-Miner-Intent delivery record; 1 for verified cost, spend or
    payment accounting. Supported testnet and batch-based records count.
  - Awarded once per Provider entrant across all its Miner-Intent pairs. Each consuming app group counts once per
    Provider. Related-party use can prove the service works but earns no extra independent-user points. Direct
    requests can earn use, repeat-use and accounting points if verified. Creating many Intents or meaningless traffic
    earns nothing extra. A new high-quality capability can still score on quality and usefulness.

## Delivery awards: Miners/Providers and Evaluators (Section 7)
Source: user screenshots, 15 Nov 2026.
For each track, judges choose the set of four qualifying independent groups that, in order:
1. Enables the most distinct commercial missions.
2. Enables, unblocks or improves the most distinct H2 app workflows.
3. Meets the most independently verified missing mission-critical Intent needs.
4. Has the strongest combined technical quality.

Ties and proof:
- Providers: remaining ties go to verified H2 mission-app consumption, then the Provider quality score.
- Evaluators: ties go to proven measurement improvement or valuable new coverage, then the validity score.
- Mission impact needs real proof: a reviewer rerunning an app, an accepted integration test, or a repeatable
  mission-specific test. Each distinct enabled mission or app workflow counts once across the winners.
- A Provider or Evaluator can qualify by proving a new mission-critical capability with a suitable test even
  while the apps that will use it are still being built. Each claimed Intent must pass its own relevant tests.
- Each independent group can win at most one delivery award per track. Related wallets, jointly controlled teams
  and materially identical submissions count as one group.

### The 20 growth points, itemised (same in every track)
- Content and education (5): public explanation or demo (2); technical tutorial explaining Telegraph's role (2); honest results, limits, lessons (1).
- Ease of adoption (5): steps with prerequisites and an example (2); working demo/repo/endpoint others can test (2); troubleshooting, costs, next steps (1).
- Organic distribution (5): 3+ original updates on separate dates (2); shared beyond own team/Discord thread (2); real technical discussion or follow-up (1).
- Community activation (5): a specific invitation with a next step (1); evidence an independent developer acted (2); a further independent contribution, integration or repeat use (2).
- Not counted: stars, likes, follows, reposts, joins. Prohibited: bought or traded engagement, fake adoption.

## Mission acceptance (a reviewer must be able to)
1. Run the app with a new, realistic input.
2. Check the useful result.
3. Inspect the real Telegraph request and its transaction/accounting evidence.
4. Test a reasonable failure case.
5. Reproduce the result from our instructions.

## Five questions every app answers
1. Who is the user or buyer, and how often do they have this problem?
2. What does it improve?
3. What does it do today?
4. Why would someone adopt it?
5. How can someone try it?

## Submission contents
1. Project details (track, missions/Intents, working link, GitHub username that starred the repo).
2. Demo, 2-5 minutes: problem, Telegraph request, intelligence and Provider evidence, observed cost, result, how to try it.
3. How to run it (beginner-friendly, sample request, expected result, network, costs, known limits).
4. Evidence (receipts, requests, accounting, endpoints, tests, rankings).
5. Short public summary with links to updates, tutorial and independent testing.
6. Showcase permission.

## Prizes
- Apps & Agents: 8 delivery awards x $225; excellence $700 / $350 / $150.
- Miners/Providers: 4 delivery x $300; excellence $500 / $300.
- Evaluators: 4 delivery x $300; excellence $500 / $300.
- December pool: 4 x $500 (new mission results, technical work); 2 x $500 (real adoption).
- App delivery awards favour: most distinct completed missions, then most distinct apps,
  then missions served by only one entrant.

## Open questions for the organizers
- Delivery-award order for Miners/Providers and Evaluators (Section 7, per-track tabs).
- Prize-payment terms and eligible countries.
- Homepage says "up to $15K"; rules say $10K.
