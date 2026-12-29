# Backend Labs • Session Resources

**Behind Every Great Experience. From API to Scale.**

Welcome to [Backend Labs](https://github.com/thebackendlabs), a developer community started by **iOS Labs**. If you've ever called an API from an app and wondered what happens after the request leaves your device, start here.

Use this archive to find workshop recordings, project code, notes and exercises. Each session includes something you can try on your own.

[Browse sessions](#session-index) · [Contribute](#contribute) · [Join us on WhatsApp](https://tinyurl.com/backendLabsWhatsAppGroup)

## Session index

| # | Session | Speaker | Date | Level |
| --- | --- | --- | --- | --- |
| 01 | [Build the Backend Behind a Bug Triage App](#session-01) | Parth Lamba | 24 Dec 2026 | Beginner |

## Session 01

### 🐛 Build the Backend Behind a Bug Triage App

**Node.js · REST APIs · Database fundamentals**

Led by **Parth Lamba**, Senior Mentor at Backend Labs, and hosted by **Khushal Jhalani**. No prior backend experience required.

A QA engineer reports a crash. A team lead assigns it to a developer and adds it to a sprint. When the team opens the sprint board, the bug appears. What did the server have to do to make that happen?

### Recording and project

- 🎥 [Find the workshop on YouTube](https://www.youtube.com/playlist?list=PLV16bwv6VhUg)
- 💻 [Browse Backend Labs project repositories](https://github.com/orgs/thebackendlabs/repositories)

### Session notes

Follow a bug from the reporting form to the sprint board. At each step, think about what the app sends and what the server should return.

| Action in the app | Backend responsibility | Question to explore |
| --- | --- | --- |
| QA submits a bug | Validate the request and save the report. | What happens if the title is empty? |
| A lead assigns a developer | Check the bug and developer exist, then save the assignment. | How should the API respond if the developer ID is unknown? |
| A lead selects a sprint | Associate the bug with that sprint. | What happens if the bug moves to another sprint? |
| The team opens the board | Find the issues for the selected sprint and return them to the app. | What should the app receive for an empty sprint? |

### Try it yourself

Imagine the iOS app crashes when someone taps **Save** with an empty title. Your task is to get that report onto the right sprint board.

1. Write down the fields you would send from the app. Which ones should the server generate?
2. Use the workshop project to submit the report. Keep the ID returned by the server.
3. Assign the bug to a developer and a sprint. Fetch the board again and look for the same ID.
4. Move the bug to another sprint. Check both boards to make sure it appears only in the new one.

**Bonus challenge** — Design a filter that shows only unassigned bugs. Share your proposed request and an example response with the community.

### Further reading

- [JavaScript Visualized - Event Loop, Web APIs, (Micro)task Queue](https://www.youtube.com/watch?v=eiC58R16hb8)
- [Project structure and Boilerplate](https://github.com/hagopj13/node-express-boilerplate)

## Contribute

Found a broken link, spotted an error or have a better example? Open an issue with the session number and your suggestion, or submit a pull request. First-time contributors are welcome.

<details>
<summary><strong>Adding a new session? Copy this template.</strong></summary>

Add a row to the session index. For example, link session 02 to <code>#session-02</code>. Copy the block below above the Contribute section, replace the sample fields and check that the links work for attendees.

```markdown
## Session 02

### Workshop title

**Topics** · Level · Date

Led by **Speaker name**

Describe what attendees will build or learn in one or two sentences.

### Recording and project

- [Watch the recording](VIDEO_URL)
- [Explore the source code](REPOSITORY_URL)
- [View slides or notes](MATERIALS_URL)

### Session notes

Summarise the main ideas and one design decision from the workshop.

### Try it yourself

Describe a small exercise and how to check the result.

### Further reading

- [Resource title](RESOURCE_URL) — Explain what this helps readers practise.
```

</details>

## Join the community

[Join Backend Labs on WhatsApp](https://tinyurl.com/backendLabsWhatsAppGroup) for upcoming sessions, questions and project discussions. If you get stuck, share what you tried, what you expected and what happened. Remove any credentials or personal data from examples before posting.

Thanks to Parth and everyone who joined our first session, asked questions and helped launch Backend Labs. ❤️

**Happy learning. Happy building.**  
Backend Labs × iOS Labs
