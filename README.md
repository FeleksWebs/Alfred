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
- Set a timer for ten minutes
- Add buy rice to my to-do list
- What's on the to-do list?
- I have finished the rice
- Remember that I like short answers
- What is 15% of 80?
- I have an idea: a shopping list
- Show my ideas
- Undo
- Open YouTube, or: search YouTube for rain sounds
- What do I have on Friday?
- Pause the music
- That's all

## Good to know

- Clicks go through the ring. He always sits behind your programs, on the desktop. When he needs you, the round button changes colour.
- He hides during full-screen games and videos. Reminders wait and the small icon turns yellow.
- Everything he knows is locked with your Windows login and stays in `%APPDATA%\Alfred Desk Buddy`. Nothing is sent anywhere.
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
| `win/` | Two questions to Windows: is a full-screen program running, and is the right Ctrl key down |
| `main.js` | Puts it all together |

## Licences

Code: MIT. Figtree font: SIL Open Font License 1.1. Electron and Koffi: MIT.
