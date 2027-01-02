# Speaking role-play, new voices and three fixes (v1.10.0)

Status: waiting for Oli's approval. Nothing is built yet.

## Why
Conversations are the closest the app gets to real speaking, but every line shows its Korean, romanisation and English, and the practice is multiple choice. You can finish one without saying a word. This release makes you say your side aloud.

## Goals
- Finish a conversation by speaking your lines from an English cue
- Hear a different person in each conversation
- Bring back the lines you missed in the daily reviews
- Fix the empty box on Today, the long Practise page and the narrow phone test

## Not in this release
- Automatic pronunciation scoring (unreliable in iPhone home-screen apps) or a live AI tutor
- New conversations, 3D, pictures or video
- New voices for letters, words, numbers, reading or grammar

It would be a failure if it needed internet, lost progress, or became another thing to read.

## 1. The conversation page
- Each line shows Korean only. Tapping it plays it and shows its romanisation and English. "Show all" opens every line.
- "Play it all" and "Slowly" stay.
- "Practise your lines" becomes **Start role-play**. Role-play replaces the multiple-choice quiz.

## 2. Role-play
```
 At a café                     2 / 4
 STAFF  🔊 🐢
 따뜻한 거요, 아이스요?

 YOUR TURN
 "Iced."
          [ Hint ]
       [ ● Record ]
       [ Show answer ]
```
1. The other person's line plays, with its Korean on screen. Two lines in a row play one after the other.
2. You see only the English for your reply. Hint shows the Korean; a second tap adds romanisation.
3. Record and say it. Recording stops on a tap or after 6 seconds. The answer then appears and plays, followed by your recording. Both can be replayed.
4. **Show answer** skips recording, for a quiet train or a blocked microphone.
5. Mark yourself **Got it** or **Again**, and the next line starts.
6. The end screen shows your score, lists missed lines, and offers "Go again" or the next course step.

Rules:
- Marking every line completes the step. There is no pass mark, because you are marking yourself. Steps already completed stay completed.
- Leaving midway stops the sound and microphone. Marks already made are kept, but the role-play restarts from the top.
- Recordings stay in memory only. They are never saved or sent anywhere, and each is dropped at the next line.
- The English cue is a deliberate exception to "Hangeul is always the prompt": that rule is for vocab drills, and this practises producing Korean.

## 3. Missed lines in the daily reviews
- **Again** adds that line to the reviews, due 12 hours later like any other miss.
- **Got it** adds nothing new. If the line is already in the reviews and due, it counts as a Good review.
- The review card plays the line before yours (if there is one) and shows the English cue. Reveal the answer, then choose Again, Hard, Good or Easy. There is no recording here, so reviews stay quick.
- Each of your lines is saved as `dl_<conversation id>_<line index>` in `state.items`. Lines may only be added to the end of a conversation, never reordered or removed. Add this rule to `CLAUDE.md`.
- The saved shape does not change, so no migration is needed. Backups must accept the new ids.

## 4. Voices
- **You** keep the current voice, so your model answers need no new audio.
- **The other six people** each get their own voice: 19 short lines in all.
- First make only the café barista's 4 lines. Oli listens and approves the voice before the rest are made.
- Exact credits are checked before generating. About 9,800 of the free plan's 10,000 monthly credits were left on 2 January 2027.
- The finished files ship with the app. It never calls ElevenLabs.

Two things found while checking:
- **Free-plan terms:** audio must be non-commercial and credit ElevenLabs. Their help page asks for "elevenlabs.io" in the title, so the credit goes directly under each conversation's title. This app is free and personal, so it fits. It would need a paid plan if it ever made money.
- **Library voices may be blocked on the free plan.** The café sample tests this. If they are blocked, use Microsoft's male Korean voice for all six people. That is free but gives one new voice, not six. Do not upgrade the plan without asking.

Audio files are currently named from their text alone. The café and the shop both say "어서 오세요.", so their two voices would overwrite each other. The other person's clips are therefore named from conversation id plus text. They are listed in `audio/index.json` so they work offline, and `make_audio.py` must keep them when it runs, even with `--force`. If one is missing, the current voice plays instead.

## 5. Three fixes
- **Empty box on Today:** hidden cards must never show. Fix it once for the whole app, not only for the backup card.
- **Practise:** all 8 tiles fit on one 402 × 874 screen, two across, without scrolling. Each has its icon, name and one short status; the descriptions go.
- **Phone test:** list every inner page, the pop-ups and each role-play state (your turn, answer shown, finished) in `tests/e2e.mjs`. Practise is marked as not allowed to scroll. Add a check that Today has no empty card.

## Approaches considered
| Approach | For | Against |
|---|---|---|
| **A. Role-play replaces the quiz (chosen)** | One clear path; you have to speak | Relies on honest self-marking |
| B. Add role-play beside the quiz | Keeps a gentler step | The quiz still lets you finish without speaking |
| C. Live AI conversation | Most realistic | Needs internet, uses credits every time, too open-ended for a beginner |

Oli chose the role-play direction in chat. Replacing the quiz outright is Claude's recommendation, to confirm with this document.

## Building and checking
- Commit the existing uncommitted tidy-ups separately first, once the tests pass.
- Keep it dependency-free. Share the recorder with the Speaking page instead of copying it. Put the marking rules in `srs.js` with tests beside them.
- Unit tests: Got it and Again, backups with the new ids, and a clip present for every line the other person says.
- Phone test: a full role-play with and without the microphone, online and offline, in light and dark.
- `?debug=1` shows microphone and playback status, because only a real iPhone can prove recording works.
- Release as v1.10.0 with a new cache version, then check the live site.
- Oli checks on the iPhone: the microphone prompt, hearing both clips, and volume after recording.
