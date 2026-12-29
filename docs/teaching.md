# How Harmony teaches

The design the agent harness will be built on. Status: proposed, not built.

**Goal:** a learner becomes fluent in speaking, reading and writing. Proposed meaning of fluent: CEFR B2 in each. That takes hundreds of hours, and Harmony says so.

## Methods

| Method | Best for | Evidence |
| --- | --- | --- |
| Real-life tasks | Speaking, listening | [52 studies, d = 0.93](https://eld.bl.uk/catalog/100089188607_0x000001); [pooled results need caution](https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/abs/call-for-cautious-interpretation-of-metaanalytic-reviews/76C39A1C16E34AEA928E69FF89F69E72) |
| Talking with an AI partner | Speaking | [16 studies, g = 0.61](https://www.cambridge.org/core/journals/recall/article/dialoguebased-computerassisted-language-learning-systems-for-second-language-speaking-development-a-threelevel-metaanalysis/31847710516602398819C5E594038E7B) |
| Spaced recall | Vocabulary, grammar patterns | [48 experiments, medium to large](https://ir.lib.uwo.ca/etd/8600/) |
| Short, clear explanations | Grammar | [34 studies, better than implicit teaching](https://www.degruyterbrill.com/document/doi/10.1075/sibil.48.18goo/html) |
| Correction that invites a retry | Accuracy in speech | [15 classroom studies, prompts beat recasts](https://www.cambridge.org/core/product/4999EE1C8379B2BF026B148EAF373CA1) |
| Easy stories, read and heard | Reading, listening, vocabulary | [49 studies, small to medium](https://nflrc.hawaii.edu/rfl/item-detail/354) |
| Writing with feedback | Writing, grammar | [34 studies, d = 0.47 at once, 0.75 later (12 studies)](https://jle.hse.ru/article/download/16516/15537) |
| Shadowing | Pronunciation, fluency | [Review of 44 studies](https://ora.ox.ac.uk/objects/uuid:3104cae1-3a6b-400a-b173-de44384238d2) |
| Retelling against the clock | Speaking fluency | [One study, 24 students](https://www.lrdc.pitt.edu/perfettilab/pubpdfs/de%20Jong%20Language%20Learning.pdf) |

The starting mix over a week is Paul Nation's [four equal parts](https://www.wgtn.ac.nz/lals/resources/paul-nations-publications/paul-nations-publications/publications/foreign-language_1125.pdf): taking in meaning, producing meaning, studying the language, and getting faster with what is known.

## Finding what works for a learner

1. Estimate speaking, listening, reading and writing separately.
2. Pick a goal, then choose among the two or three methods that serve that goal. Never compare methods across goals.
3. Check two to seven days later, unaided, inside a normal conversation.
4. Score the result against the predicted chance of remembering that item, so hard items don't count against a method.
5. Give more time to methods that beat expectations. Keep about one activity in five for the others.
6. Ask what the learner enjoys, explain changes, and let them overrule.

Limits:

- Until a method has about 20 delayed checks, follow the research and the learner's preference. The number is a starting guess.
- Speaking, reading and writing always keep some time.
- Never sort learners by "learning style". [There is no adequate evidence for it.](https://pubmed.ncbi.nlm.nih.gov/26162104/)
- This approach is unproven for adults learning a language. [The closest trial](https://arxiv.org/html/2402.01669v2) was 265 children learning math.

## Harness

- The model teaches. Code plans and keeps score.
- Methods are files: goal, skills, levels, instructions, success check.
- The planner is code and makes no AI requests.
- The tutor graph makes one AI request per turn.
- The review graph runs once per lesson.
- The learner record stays on the person's computer.
- Spaced recall: `ts-fsrs` (MIT).
