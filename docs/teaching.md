# How Harmony teaches

The design the agent harness will be built on. Status: proposed, not built.

**Goal:** a learner becomes fluent in speaking, reading and writing. Proposed meaning of fluent: CEFR B2 in each. That takes hundreds of hours, and Harmony says so.

## Methods

| Method | With Harmony | Best for | Evidence |
| --- | --- | --- | --- |
| Real-life tasks | Order dinner, call a landlord, tell a story | Speaking, listening | [52 studies, d = 0.93](https://eld.bl.uk/catalog/100089188607_0x000001); [pooled results need caution](https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/abs/call-for-cautious-interpretation-of-metaanalytic-reviews/76C39A1C16E34AEA928E69FF89F69E72) |
| Talking with an AI partner | Open conversation at the learner's level; goal-based talks and mixing voice with text did best | Speaking | [16 studies, g = 0.61](https://www.cambridge.org/core/journals/recall/article/dialoguebased-computerassisted-language-learning-systems-for-second-language-speaking-development-a-threelevel-metaanalysis/31847710516602398819C5E594038E7B) |
| Spaced recall | Words return just before they would be forgotten | Vocabulary, grammar patterns | [48 experiments, medium to large](https://ir.lib.uwo.ca/etd/8600/) |
| Short, clear explanations | One rule, two examples, then use it | Grammar | [34 studies, better than implicit teaching](https://www.degruyterbrill.com/document/doi/10.1075/sibil.48.18goo/html) |
| Correction that invites a retry | "Almost. Try the past tense?" | Accuracy in speech | [15 classroom studies, prompts beat recasts](https://www.cambridge.org/core/product/4999EE1C8379B2BF026B148EAF373CA1) |
| Easy stories, read and heard | Short stories with almost no unknown words | Reading, listening, vocabulary | [49 studies, small to medium](https://nflrc.hawaii.edu/rfl/item-detail/354) |
| Writing with feedback | Messages, a diary, then longer pieces | Writing, grammar | [34 studies, d = 0.47 at once, 0.75 later (12 studies)](https://jle.hse.ru/article/download/16516/15537) |
| Shadowing | Speak along with Harmony, copying her rhythm | Pronunciation, fluency | [Review of 44 studies](https://ora.ox.ac.uk/objects/uuid:3104cae1-3a6b-400a-b173-de44384238d2) |
| Retelling against the clock | Tell the same story three times, faster each time | Speaking fluency | [One study, 24 students](https://www.lrdc.pitt.edu/perfettilab/pubpdfs/de%20Jong%20Language%20Learning.pdf) |

The d and g figures measure effect size: around 0.4 is small and 1.0 is large in language research. They come from different kinds of studies, so they don't rank the methods.

Worth testing later: ear training on sounds the learner's own language lacks, using several voices. The main studies on it could not be opened.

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
- Speaking, reading and writing always keep some time. If someone avoids writing, it gets shorter and easier, but stays.
- Enjoyment decides between methods that work about equally well.
- Never sort learners by "learning style". [There is no adequate evidence for it.](https://pubmed.ncbi.nlm.nih.gov/26162104/)
- This approach is unproven for adults learning a language. [The closest trial](https://arxiv.org/html/2402.01669v2) was 265 children learning math.

## The path to fluency

The US Foreign Service Institute's figures, [as listed by Atlas & Boots](https://www.atlasandboots.com/foreign-service-institute-language-difficulty/), are for native English speakers in full-time classes. The last column spreads the same hours over an hour a day.

| Languages | Class hours | At one hour a day |
| --- | --- | --- |
| Danish, Dutch, French, Italian, Portuguese, Romanian, Spanish, Swedish | 575–600 | About 1.6 years |
| German | 750 | About 2 years |
| Indonesian | 900 | About 2.5 years |
| Bulgarian, Croatian, Czech, Estonian, Finnish, Greek, Hindi, Hungarian, Latvian, Lithuanian, Polish, Russian, Slovak, Slovenian, Turkish, Ukrainian, Vietnamese | 1,100 | About 3 years |
| Arabic, Japanese, Korean | 2,200 | About 6 years |

The order changes with the learner's first language. For learners of English, Cambridge estimates [500–600 guided hours](https://support.cambridgeenglish.org/hc/en-gb/articles/202838506-Guided-learning-hours) to reach B2.

Each skill is tracked on its own:

| Stage | Speaking and listening | Reading | Writing |
| --- | --- | --- | --- |
| A1–A2 | Everyday exchanges, with help | The script, signs, short messages | The script, notes, simple messages |
| B1 | Tell stories, handle travel and errands | Easy stories, simple articles | Emails, a diary |
| B2 | Long conversations without strain | News, novels with some help | Clear opinions and reports |
| C1–C2 | Nuance, humor, work and debate | Nearly anything | Polished writing for any reader |

Harmony can estimate a level, but only an official exam can certify it.

## What the languages change

- **New scripts** start with a short course in reading and writing the script. Typing comes first, handwriting could come later. The list is in [languages.md](languages.md).
- **Tones:** Vietnamese needs ear training for tones early on.
- **Language packs:** each language needs its own grammar order, common words, easy stories and typical mistakes. A fluent speaker should check each pack.
- **AI quality varies:** a model that teaches Spanish well may teach Estonian badly. Each model needs testing per language, and Harmony should warn people about weak pairs.

## Harness

- The model teaches. Code plans and keeps score.
- Methods are files: goal, skills, levels, instructions, success check.
- The planner is code and makes no AI requests.
- The tutor graph makes one AI request per turn.
- The review graph runs once per lesson. It lists new words, repeated mistakes and what to check later.
- The learner record stays on the person's computer: each skill's level, every word's history, and results by method.
- Spaced recall: `ts-fsrs` (MIT). It also gives the predicted chance of remembering that the comparison needs.
- Launch doesn't wait for studies with learners. The website must not claim that adapting to the learner is proven.
