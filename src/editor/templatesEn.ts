import type { Templates } from './templates';
import { monday, today } from './templateDates';

export const en: Templates = {
  guide: () => `# Syntax guide

## Text

**Bold**, *italic*, ~~strikethrough~~, \`code\` and [a link](https://commonmark.org).
A sentence with a footnote[^1].

[^1]: The text of the note appears at the end.

## Lists

- An item
    - Another one inside
1. First
2. Second

- [x] Finished task
- [ ] Pending task

## Quotes and callouts

> A quote.

> [!TIP]
> NOTE, IMPORTANT, WARNING and CAUTION also exist.

## Table

| Left | Center | Right |
| :--- | :----: | ----: |
| a    |   b    |     c |

## Code

\`\`\`js
const greeting = 'Hello';
\`\`\`

## Formulas and diagrams

The formula $E = mc^2$ is inline and this one has its own block:

$$
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
$$

\`\`\`mermaid
flowchart LR
  A[Write] --> B[Review]
\`\`\`
`,
  blog: () => `---
title: "Post title"
description: "One-sentence summary."
pubDate: ${today()}
tags: []
draft: true
---

Introduce the topic and what the reader will learn.

## First section

Develop the main idea.

## Conclusion

Sum up what matters.
`,
  readme: () => `# Project name

What it does and who it is for, in one sentence.

## Installation

\`\`\`sh
npm install
\`\`\`

## Usage

\`\`\`sh
npm start
\`\`\`

## Contributing

Open an issue before proposing a large change.

## License

MIT
`,
  meeting: () => `# Meeting notes

- **Date:** ${today()}
- **Attendees:**
- **Goal:**

## Agenda

1. First topic
2. Second topic

## Notes

What matters about each topic, in a few sentences.

## Decisions

- What was decided and why.

## Action items

| Task | Owner | Due date |
| :--- | :---- | :------- |
|      |       |          |

## Next meeting

Date and pending topics.
`,
  week: () => `# Week of ${monday()}

## Priorities

1. What cannot be left undone
2. The next most important thing
3. If there is time

## Monday

- [ ] Task

## Tuesday

- [ ] Task

## Wednesday

- [ ] Task

## Thursday

- [ ] Task

## Friday

- [ ] Task

## Weekend

- [ ] Task

## Review

- **What went well:**
- **What I would change:**
- **What moves to next week:**
`,
  project: () => `# Project plan

> [!NOTE]
> Sum up in two sentences what you want to achieve and for whom.

## Goals

- A result that can be measured.

## Scope

**Included:**

- What will be done.

**Not included:**

- What is left out, to avoid misunderstandings.

## Phases

| Phase       | Result | Date |
| :---------- | :----- | :--- |
| Preparation |        |      |
| Development |        |      |
| Delivery    |        |      |

## Tasks

- [ ] First task
- [ ] Second task

## Risks

| Risk | Likelihood | Impact | What to do |
| :--- | :--------: | :----: | :--------- |
|      |   Medium   |  High  |            |

## Open questions

- What is still undecided and who decides it.
`,
  study: () => `# Study notes

- **Subject:**
- **Topic:**
- **Date:** ${today()}

## Key ideas

- The main idea, in your own words.

## Concepts

| Concept | Definition | Example |
| :------ | :--------- | :------ |
|         |            |         |

## Explanation

Explain the topic as if you were telling someone else about it.

> [!IMPORTANT]
> What you definitely need to remember.

## Review questions

1. A question this topic answers.

## Summary

Three sentences, without looking at the notes above.

## Sources

- Book, page or link.
`,
  report: () => `# Report title

- **Author:**
- **Date:** ${today()}

## Summary

The conclusion and what you recommend, for anyone who only reads this part.

## Background

Why this report exists and what question it answers.

## Method

Where the data comes from and how it was analysed.

## Results

| Metric | Before | Now |
| :----- | -----: | --: |
|        |        |     |

## Conclusions

What the results mean and what their limits are.

## Recommendations

1. What to do, who does it and when.
`,
  decision: () => `# Decision: short title

- **Status:** proposed
- **Date:** ${today()}
- **Decided by:**

## Context

What the problem is and what limits the solution.

## Options

### Option A

- **For:**
- **Against:**

### Option B

- **For:**
- **Against:**

## Decision

Which option is chosen and why.

## Consequences

- What gets better, what gets worse and what to review later.
`,
  bug: () => `# Bug: what fails and where

## Description

What happens, in one or two sentences.

## Steps to reproduce

1. Open the page
2. Press the button
3. See the error

## Expected result

What should happen.

## Actual result

What happens. Add a screenshot if it helps.

## Environment

- **Version:**
- **System:**
- **Browser:**

## Log

\`\`\`text
Paste the error message here.
\`\`\`
`,
  changelog: () => `# Changelog

The important changes in each version, newest first.

## Unreleased

### Added

- A new feature.

### Changed

- Something that now works differently.

### Fixed

- A bug that no longer happens.

## 1.0.0 - ${today()}

### Added

- First version.
`,
  resume: () => `# Full name

Profession or speciality

City | email@example.com | [Website](https://example.com)

## Profile

What you do, how much experience you have and what you are looking for, in two or three sentences.

## Experience

### Job title, Company

*Month year - present*

- An achievement, with a figure if possible.

### Previous job title, Company

*Month year - month year*

- An achievement, with a figure if possible.

## Education

### Degree, School

*Year - year*

## Skills

- **Technical:**
- **Languages:**
`,
};
