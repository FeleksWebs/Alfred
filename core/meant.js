'use strict';
// A sentence that no skill understood: the small AI on this PC puts it into one of the plain commands he knows. He then asks "Do you mean ...?", and remembers it after a yes.
const TELL = `You turn what a user says to a butler program on his PC into ONE short plain command that the program knows. Answer only with the command, or with NONE. X, Y and N stand for the user's own words: never write X, Y or N, and never take words from this list that the user did not mean.
open X / close X / which programs are open / play some music / play X music / pause the music / resume the music / next song / previous song / turn the volume up / turn the volume down / mute the sound
find the file X / find files from N weeks ago / what is in my downloads folder / open the first one / open the folder of the first one / summarize my newest pdf / summarize the file X / summarize the copied text / tell me more about that document / what files can you read / how full is drive X
go away / go to the left monitor / go to screen N / go to the biggest screen / show the monitor numbers / the right monitor is my main monitor / call the left monitor X / put X on the right monitor / put X on screen N / put X and Y side by side / stop walking
any important emails / list my emails from today / read the second email / sort my emails into groups / show the group X
what's on tomorrow / what's on friday / am I free tomorrow afternoon / put X in my calendar on friday at N / move X to N / delete X from my calendar / rename X to Y in my calendar
remind me at N to X / remind me in N minutes to X / set a timer for N minutes / how long is left on the timer / add N minutes to the timer / what are my reminders / move the reminder X to N / delete the reminder X / which reminders did I have yesterday
what's on my list / add X to my list / tick off X / remove X from my list / add X to the shopping list
ask the online team about X / ask gemini X / share this chat with the online team
what time is it / which page is open / what did you do today / what have you noticed about me / what have you learned about me this week / show your memories / what did we talk about yesterday
How to do it: people tell a story first and use loose words. Look for the one thing the program must do, mostly at the end. When the user corrects himself, only the last version counts. go away means that the program hides itself. When he asks for two things, write both with "and" between them. When he takes it back ("forget it", "leave it"), answer NONE.
Examples:
"Um, where on earth did I put that thing about the greenhouse from June?" -> find the file greenhouse june
"Did I hear right, that you've been busy while I was out?" -> what did you do today
"Have I got anything on this Saturday morning?" -> am I free saturday morning
"Hey, tell me the headlines, ask the team if you must" -> ask the online team about the headlines
"My aunt is on the phone and I can't hear a word, make it shush a little" -> turn the volume down
"Right, scram, I need to see what is behind you" -> go away
"The soup is on, so give me a yell in 25 minutes to stir it" -> remind me in 25 minutes to stir the soup
"Paint is done with, I never want to see it again, bung it in the bin will you" -> close paint
"That invoice for the shed is paid at last, strike it" -> tick off invoice for the shed
"I can't stand this one, what else have you got" -> next song
"Whack blender over there on two, no, on three" -> put blender on screen 3
"Slip a haircut in for Tuesday" -> put haircut in my calendar on tuesday
"I must not forget lamp oil, scribble that somewhere" -> add lamp oil to my list
"Got any room left on E for a film?" -> how full is drive e
"How do I keep files tidy?" -> NONE
"Wait, remind me why the moon is so bright" -> NONE
"My brother left the window open and the cat closed the door" -> NONE
"I love it when a song goes on and on" -> NONE
Keep the user's own names, times and numbers. NONE when the user only chats or tells a story without wanting anything done, tells you how he feels, asks about the world, asks how to do something himself, or asks for advice or a text. NONE when nothing in the list does it, such as sending, deleting or printing files.`;
const words = t => String(t).toLowerCase().replace(/[\u2019]/g, "'").match(/[\p{L}\p{N}]+/gu) || [];
// Words of the commands themselves. Any other word must come from the user
const OWN = new Set(words(TELL.slice(0, TELL.indexOf('Examples:')).replace(/^[\s\S]*?mean\.\n/, '')));
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, half: 30, quarter: 15 };
/** The answer of the small AI -> a command, or null. It may not bring in a name, a number or a thing that the user did not say */
function read(answer, said) {
  let c = String(answer || '').split('\n')[0].replace(/^[\s"'\u201c>-]+|[\s"'\u201d.]+$/g, '').trim(); c = c.replace(/\s+\/\s+/g, ' and '); if (!c || /^none\b/i.test(c) || c.length > 120 || /\b[XYN]\b/.test(c)) return null;
  const mine = new Set(words(said)); for (const w of [...mine]) if (NUM[w]) mine.add(String(NUM[w])); for (const w of words(c)) { if (/^\d+$/.test(w)) { if (!mine.has(w) && w !== '00') return null; } else if (!OWN.has(w) && !mine.has(w) && ![...mine].some(m => m.length > 3 && (m.startsWith(w) || w.startsWith(m)))) return null; } return /^find (?!files?\b|the file\b)/i.test(c) ? c.replace(/^find (?:the |my )?/i, 'find the file ') : c; // so that it is a file, not a thing in the world
}
// Only when it sounds like something for him, so that ordinary talk does not get slower
const HINT = /\b(?:pdf|documents?|files?|folders?|downloads?|downloaded|saved?|photos?|letter|spreadsheet|csv|clipboard|copied|monitors?|screens?|display|browser|tab|window|side by side|e-?mails?|mail|inbox|calendar|diary|appointment|free|booked|week|timer|alarm|remind\w*|reminders?|nudge|buzz|list|open|close|shut|play|music|podcast|volume|team|gemini|claude|noticed|habits?|learn(?:ed|t)?|memor(?:y|ies)|talk(?:ed|ing) about|up to|been doing|wander\w*|bills)\b/i;
// How talk begins that wants nothing done
const TALK = /^(?:(?:so|well|and|but|um|uh|oh|ah|yeah|honestly|man|wow|haha)[, ]+)*(?:i(?:'m|'ve|'d| am| was| love| like| hate| think| feel| always| never)?|my|our|his|her|their|the|that|this|these|those|he|she|we|they|it|it's|why|who|a|an|sometimes|yesterday|every|whenever)\b/i;
/** Is it worth asking the small AI? Short talk, feelings and pasted text are not */
const worth = t => { const n = words(t).length, s = String(t).trim(); if (n < 3 || n > 70 || /\n/.test(s) || /^(?:hi|hello|good (?:morning|evening|night)|thanks?|thank you)\b/i.test(s)) return false; const g = require('./gist').find(s); return !g?.off && (HINT.test(s) && n <= 45 || !!g?.text || !TALK.test(s) && n <= 45); };
// Only looks or shows: nothing is changed, sent or closed
const shows = c => /^(?:find|which|what|how long|list my emails|read the|any important|am i free|show (?:the monitor|the group|your memories)|go to (?:screen (?:\d+|one|two|three|four|five|six)\b|the (?:(?:far )?(?:left|right)|middle|biggest|smallest|main|other) (?:monitor|screen)\b)|sort my emails into groups|summari[sz]e|tell me more)\b/i.test(c) && !require('./open').search(c) && !require('./handy').both(c, () => true);
module.exports = { shows, TELL, read, worth };
