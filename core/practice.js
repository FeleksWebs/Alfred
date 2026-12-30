'use strict';

// Practice sentences Alfred uses to test his own hearing on an empty setup.
// Two thirds (100) should be understood; one third (50) are normal chat he should not catch.

function sayText(r) {
  return r && typeof r.say === 'string' ? r.say : '';
}

function known(r) {
  return Boolean(r && !r.unknown && sayText(r).trim().length > 0);
}

function knownMatch(re) {
  return function (r) {
    return known(r) && re.test(sayText(r));
  };
}

function knownAct(acts) {
  return function (r) {
    return Boolean(r && !r.unknown && acts.includes(r.act));
  };
}

function unknown(r) {
  return Boolean(r && r.unknown);
}

const TIME_RE = /\d|o'clock|noon|midnight|past|to/i;
const DAY_RE = /monday|tuesday|wednesday|thursday|friday|saturday|sunday/i;
const MONTH_RE = /jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/i;
const DATE_RE = /monday|tuesday|wednesday|thursday|friday|saturday|sunday|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d/i;

const CASES = [
  // Time and date questions (12)
  { say: 'what time is it', ok: knownMatch(TIME_RE) },
  { say: 'um could you tell me the time please', ok: knownMatch(TIME_RE) },
  { say: 'do you have the time right now', ok: knownMatch(TIME_RE) },
  { say: 'time please', ok: knownMatch(TIME_RE) },
  { say: 'well how late is it getting now', ok: knownMatch(TIME_RE) },
  { say: 'hey Alfred what time have we got', ok: knownMatch(TIME_RE) },
  { say: 'what is the date today', ok: knownMatch(DATE_RE) },
  { say: 'what day of the week is it', ok: knownMatch(DAY_RE) },
  { say: 'um is today Tuesday or what day is it', ok: knownMatch(DAY_RE) },
  { say: 'date today please', ok: knownMatch(DATE_RE) },
  { say: 'which month are we in right now', ok: knownMatch(MONTH_RE) },
  { say: 'what year is it today', ok: knownMatch(/\b\d{4}\b/) },

  // Sums (12)
  { say: 'what is 12 times 7', ok: knownMatch(/\b84\b/) },
  { say: 'um what is 45 plus 38', ok: knownMatch(/\b83\b/) },
  { say: 'could you work out 144 divided by 12 for me', ok: knownMatch(/\b12\b/) },
  { say: '100 minus 37', ok: knownMatch(/\b63\b/) },
  { say: 'well how much is 9 multiplied by 9', ok: knownMatch(/\b81\b/) },
  { say: 'calculate 250 plus 175 please', ok: knownMatch(/\b425\b/) },
  { say: 'what is half of 64', ok: knownMatch(/\b32\b/) },
  { say: 'what is 20 percent of 150', ok: knownMatch(/\b30\b/) },
  { say: 'add 19 and 24 together for me', ok: knownMatch(/\b43\b/) },
  { say: 'take 18 away from 50', ok: knownMatch(/\b32\b/) },
  { say: 'how much is 15 times 4 plus 6', ok: knownMatch(/\b66\b/) },
  { say: 'what is 81 over 9', ok: knownMatch(/\b9\b/) },

  // Units (10)
  { say: 'convert 100 celsius to fahrenheit', ok: knownMatch(/\b212\b/) },
  { say: 'what is 32 fahrenheit in celsius', ok: knownMatch(/\b0(\.0+)?\b/) },
  { say: 'how many miles is 10 kilometers', ok: knownMatch(/6\.2\d?/) },
  { say: 'um 5 miles in km please', ok: knownMatch(/8\.0[45]?|\b8\b/) },
  { say: 'change 10 kilograms to pounds for me', ok: knownMatch(/22(\.0\d?)?/) },
  { say: 'how many centimeters in 10 inches', ok: knownMatch(/25\.4/) },
  { say: 'well how many grams is 2 kilograms', ok: knownMatch(/2,?000/) },
  { say: 'convert 500 milliliters to liters', ok: knownMatch(/0\.5/) },
  { say: '20 celsius in fahrenheit', ok: knownMatch(/\b68\b/) },
  { say: 'how many feet is 3 meters', ok: knownMatch(/9\.8\d?/) },

  // To-do list: add, show, tick, remove (12)
  { say: 'add buy milk to my to-do list', ok: known },
  { say: 'um please put water the plants on my list', ok: known },
  { say: 'I need to call Clara later add that as a task', ok: known },
  { say: 'add fix the garden gate to my tasks please', ok: known },
  { say: 'new task pack the travel bag', ok: known },
  { say: 'what is on my to-do list', ok: known },
  { say: 'well show me my tasks please', ok: known },
  { say: 'remove buy milk from my to-do list', ok: known },
  { say: 'delete fix the garden gate from my tasks', ok: known },

  // Reminders and timers with many ways to say a time (14)
  { say: 'remind me in 10 minutes to check the oven', ok: known },
  { say: 'set a timer for 5 minutes please', ok: known },
  { say: 'um remind me at half past four to stretch my legs', ok: known },
  { say: 'could you set an alarm for quarter to nine tonight', ok: known },
  { say: 'remind me at 3 pm to ring Bram', ok: known },
  { say: 'timer for 90 seconds', ok: known },
  { say: 'well remind me in an hour and a half to take a break', ok: known },
  { say: 'set a reminder for tomorrow morning at eight to feed the cat', ok: known },
  { say: 'remind me at quarter past six to start dinner', ok: known },
  { say: 'ping me in twenty minutes about the laundry', ok: known },
  { say: 'remind me at noon to take my vitamins please', ok: known },
  { say: 'set a 25 minute timer for reading', ok: known },
  { say: 'um could you nudge me at 18:30 to water the herbs', ok: known },
  { say: 'remind me tonight at ten to lock the back door', ok: known },

  // Repeating reminders (8)
  { say: 'remind me every day at 8 am to take my medicine', ok: known },
  { say: 'set a daily reminder at nine in the evening to lock up', ok: known },
  { say: 'um remind me every Monday morning to put out the bins', ok: known },
  { say: 'every Friday at 5 pm remind me to tidy the desk', ok: known },
  { say: 'please remind me every weekday at 7:30 to brew the tea', ok: known },
  { say: 'well set a weekly reminder on Sunday night to plan the meals', ok: known },
  { say: 'remind me every two hours to drink some water', ok: known },
  { say: 'remind me every morning to open the curtains', ok: known },

  // Memories (8)
  { say: 'remember that Tessa likes green tea without sugar', ok: knownAct(['remembered']) },
  { say: 'um remember that the spare key is under the blue pot', ok: knownAct(['remembered']) },
  { say: 'please remember that Owen prefers calls in the afternoon', ok: knownAct(['remembered']) },
  { say: 'well remember that my bike lock code is four one nine two', ok: knownAct(['remembered']) },
  { say: 'Alfred remember that Nadia is allergic to peanuts', ok: knownAct(['remembered']) },
  { say: 'could you remember that the boiler gets checked in October', ok: knownAct(['remembered']) },
  { say: 'remember that Leo lives on Maple Street', ok: knownAct(['remembered']) },
  { say: 'hey remember that Priya brings her own mug for coffee', ok: knownAct(['remembered']) },

  // Jokes (4)
  { say: 'tell me a joke', ok: known },
  { say: 'um do you know any good jokes', ok: known },
  { say: 'make me laugh please', ok: known },
  { say: 'well tell a quick joke if you have one', ok: known },

  // Coin and dice (5)
  { say: 'flip a coin', ok: knownMatch(/heads|tails/i) },
  { say: 'um could you toss a coin for me please', ok: knownMatch(/heads|tails/i) },
  { say: 'roll a die', ok: knownMatch(/[1-6]/) },
  { say: 'well roll two dice for me', ok: knownMatch(/\d/) },
  { say: 'roll a twenty sided die please', ok: knownMatch(/\d/) },

  // Hide and come back (5)
  { say: 'hide away for a bit please', ok: knownAct(['hide', 'stage']) },
  { say: 'um could you step out of sight for now', ok: knownAct(['hide', 'stage']) },
  { say: 'go hide Alfred', ok: knownAct(['hide', 'stage']) },
  { say: 'come back now please', ok: knownAct(['hide', 'stage']) },
  { say: 'well you can come back out now', ok: knownAct(['hide', 'stage']) },

  // Show or close the chat (5)
  { say: 'open the chat please', ok: knownAct(['stage']) },
  { say: 'um show me the chat window', ok: knownAct(['stage']) },
  { say: 'bring up the chat', ok: knownAct(['stage']) },
  { say: 'close the chat please', ok: knownAct(['stage']) },
  { say: 'well you can hide the chat window now', ok: knownAct(['stage']) },

  // Greetings and thanks (5)
  { say: 'good morning Alfred', ok: known },
  { say: 'hello there', ok: known },
  { say: 'well good evening to you', ok: known },
  { say: 'thank you very much', ok: known },
  { say: 'thanks a lot Alfred', ok: known },

  // Normal chat that code must not catch (50)
  { say: 'why is the sky blue', ok: unknown },
  { say: 'I had pasta for lunch', ok: unknown },
  { say: 'my brother walks the dog at five', ok: unknown },
  { say: 'tell me about the history of clocks', ok: unknown },
  { say: 'um I think it might rain later today', ok: unknown },
  { say: 'well that tea went cold faster than I thought', ok: unknown },
  { say: 'how do whales sleep without drowning', ok: unknown },
  { say: 'Clara baked sourdough bread again this weekend', ok: unknown },
  { say: 'do you think autumn is better than spring', ok: unknown },
  { say: 'I left my scarf on the train yesterday', ok: unknown },
  { say: 'funny how quiet the street gets on Sundays', ok: unknown },
  { say: 'what makes bread rise in the oven', ok: unknown },
  { say: 'Bram says the old bridge near the mill is closing for repairs next month', ok: unknown },
  { say: 'not sure what to cook for dinner tonight', ok: unknown },
  { say: 'why do cats always sit on warm laptops', ok: unknown },
  { say: 'well I finally finished that long mystery novel last night', ok: unknown },
  { say: 'the kettle sounds louder than usual this week', ok: unknown },
  { say: 'how tall can redwood trees actually grow', ok: unknown },
  { say: 'um my neighbor planted yellow tulips along the fence', ok: unknown },
  { say: 'Tessa brought three jars of plum jam from her aunt', ok: unknown },
  { say: 'I always forget why I walked into the kitchen', ok: unknown },
  { say: 'what is the difference between a moth and a butterfly', ok: unknown },
  { say: 'too much coffee already', ok: unknown },
  { say: 'Owen spent two hours fixing his old wooden chair on Saturday', ok: unknown },
  { say: 'why do onions make your eyes water so badly', ok: unknown },
  { say: 'well the wind rattled the shutters all night long', ok: unknown },
  { say: 'I wonder how people navigated ships before compasses existed', ok: unknown },
  { say: 'Nadia got a new bicycle with a wicker basket in front', ok: unknown },
  { say: 'the bakery on Oak Lane runs out of croissants before nine', ok: unknown },
  { say: 'could you explain how rainbows form after a storm', ok: unknown },
  { say: 'um honestly I am a bit tired after that long walk', ok: unknown },
  { say: 'Leo painted his hallway pale green and it looks rather nice', ok: unknown },
  { say: 'why do some birds fly south for the winter', ok: unknown },
  { say: 'pretty sure the postman already came by earlier', ok: unknown },
  { say: 'Priya says the soup at the corner cafe is worth trying', ok: unknown },
  { say: 'what was the first bridge built across the Thames', ok: unknown },
  { say: 'I tried making pancakes from scratch and burned the first two', ok: unknown },
  { say: 'well nobody warned me how heavy wet snow can be', ok: unknown },
  { say: 'how do violins make such different sounds from guitars', ok: unknown },
  { say: 'my cousin moved to a small town near the coast last spring', ok: unknown },
  { say: 'um what kind of wood works best for a cutting board', ok: unknown },
  { say: 'the park looks completely different once the leaves fall', ok: unknown },
  { say: 'we walked six miles along the river path and saw two herons', ok: unknown },
  { say: 'why does toasted bread smell so much better than plain bread', ok: unknown },
  { say: 'not a single cloud in the sky this afternoon', ok: unknown },
  { say: 'my old coat is missing two buttons again', ok: unknown },
  { say: 'how did people keep food cold before fridges were invented', ok: unknown },
  { say: 'well I think the cat prefers the cardboard box to her bed', ok: unknown },
  { say: 'do bees really dance to show where the flowers are', ok: unknown },
  { say: 'um I might try growing basil on the windowsill this year', ok: unknown }
];

module.exports = { CASES };
