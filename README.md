# Alfred

A private desktop assistant for Windows that floats over your other programs as a see-through ring of dots. Works offline.

So far: the ring, the text chat, talking (hold the right Ctrl key), a voice, memories, a to-do list, reminders, sums, opening programs and websites, reading your calendar files, and a local AI to talk with. He also reads your Thunderbird emails (never sends or deletes) and can ask an online AI, only when you say so. He can put events in your calendar files after a yes, and find files by name and date.

The local AI needs [Ollama](https://ollama.com) and one model. Alfred starts it by himself, uses it only on this PC, and unloads it when a full-screen game starts. Without it, the simple commands below still work.

## Try him

- Click the round button in the corner of the screen to write to him, or drag it to another place. Click anywhere else to close the chat. The small ring near the clock does the same, also when a window covers the desktop. Right-click it for the menu.
- **Show me** in the menu plays each light and shape.
- **Settings > Check this PC** reads the graphics card and memory, and can time the local AIs you already have.

Things to write in the chat:

- Remind me to call the dentist tomorrow at ten
- Remind me every second Friday at 9 to put the bins out (also: every 3 weeks, on the 5th of every month, every year on 3 May)
- Remind me every Tuesday at 19:00 for 6 weeks to stretch (also: until March, 5 times in total); move the bins reminder to Friday, or only this week
- Did I have any reminders yesterday? What was in my calendar last week? Did I miss any reminders? When was my last haircut?
- Set a timer for ten minutes
- Add buy rice to my to-do list
- What's on the to-do list?
- I have finished the rice
- Remember that I like short answers
- What is 15% of 80?
- I have an idea: a recipe book
- Show my ideas
- Undo
- Open YouTube, or: search YouTube for rain sounds
- What do I have on Friday?
- Organize my emails
- Add milk and eggs to the shopping list
- Put the garden show in my calendar from Friday to Sunday
- Pause the music
- Summarise my latest download (PDF, Word, Excel, PowerPoint, text; read here, by the local AI)
- Five minutes of Korean
- Try another way to disappear; I like this one; appear differently
- Show me another pop-up (the small window for calendar and emails)
- Can you read this thing? (He says when he lacks a skill, and asks: write it on the list for his builders?)
- What did the AI team say? (a window with everything that was sent and what came back; it also opens when an answer comes)
- Tick everything on my to-do list; what programs can you open?
- What have you noticed about me? Stop noticing my music
- That's all

## Good to know

- Clicks go through the ring. He always sits behind your programs, on the desktop. When he needs you, the round button changes colour.
- He hides during full-screen games and videos. Reminders wait and the small icon turns yellow.
- Everything he knows is locked with your Windows login and stays in `%APPDATA%\Alfred Desk Buddy`. Nothing is sent anywhere.
- His manner follows yours: short and calm when you are cross, dry only when you joke, one small surprise a week. Say "no more remarks" or "be yourself again".
- He learns how you are, only when you switch it on: your mood (a word, a day and a time), how you like answers, and what you say about yourself. Ask: what did you learn this week? How was my mood this week?
- He can notice habits (programs, music, times), only when you switch it on. He counts on this PC, never looks inside a program, and asks before he remembers anything.
- He refuses to remember passwords, PINs and card numbers.

## For developers

```
npm install
npm start
npm test
npm run check    # looks for personal details, run before every upload
npm run build    # makes the Windows installer
```

| Folder | What is in it |
|---|---|
| `core/` | Dates, money, sums, memory, to-do, reminders, jobs. Plain code with tests, no AI |
| `ui/` | The dots, the chat and the memory page |
| `win/` | A few questions to Windows: is a full-screen program running, is the right Ctrl key down, which programs are open |
| `boot.js` | Starts him, and brings the old files back when a new skill stops him from starting |
| `main.js` | Puts it all together |

## Licences

Code: MIT. Figtree font: SIL Open Font License 1.1. Electron and Koffi: MIT.
