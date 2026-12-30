'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../core/everyday');

// Fixed clock: Wednesday 7 October 2026 15:30 local time.
const NOW = new Date(2026, 9, 7, 15, 30, 0);

function seq(values) {
  let i = 0;
  return () => {
    const v = values[i % values.length];
    i += 1;
    return v;
  };
}

describe('core/everyday - understood sentences', () => {
  const cases = [
    // Time (10)
    ['do you have the time', { as: 'what time is it' }],
    ['time please', { as: 'what time is it' }],
    ['how late is it getting', { as: 'what time is it' }],
    ['what time have we got', { as: 'what time is it' }],
    ['got the time', { as: 'what time is it' }],
    ["what's the clock say", { as: 'what time is it' }],
    ['um, hey Alfred, could you tell me what time it is right now please?', { as: 'what time is it' }],
    ['what is the time', { as: 'what time is it' }],
    ['what does the clock say', { as: 'what time is it' }],
    ['do you know what time it is for me', { as: 'what time is it' }],

    // Date, day, week, countdown (13)
    ['what is the date today', { as: "what's the date" }],
    ['date today please', { as: "what's the date" }],
    ['what day of the week is it', { as: "what's the date" }],
    ['which day is it', { as: "what's the date" }],
    ['is today Tuesday or what day is it', { as: "what's the date" }],
    ['well Alfred, what day of the weak is it right now?', { as: "what's the date" }],
    ['what week is it', { as: 'what week is it' }],
    ['which week of the year are we in', { as: 'what week is it' }],
    ['what weak is it', { as: 'what week is it' }],
    ['how long until Friday', { as: 'how long until Friday' }],
    ['how many days until Monday', { as: 'how long until Monday' }],
    ['is today Wednesday', { say: 'Yes, {sir}, today is Wednesday.' }],
    ['is today Tuesday', { say: 'No, {sir}, today is Wednesday.' }],

    // Calendar questions on fixed date Wednesday 7 October 2026 (25)
    ['which month are we in', { say: 'It is October, {sir}.' }],
    ['what is next month', { say: 'Next month is November, {sir}.' }],
    ['what was last month', { say: 'Last month was September, {sir}.' }],
    ['what year is it', { say: 'It is 2026, {sir}.' }],
    ['do you know what year it is', { say: 'It is 2026, {sir}.' }],
    ['is it a leap year', { say: 'No, {sir}, 2026 is not a leap year.' }],
    ['is 2028 a leap year', { say: 'Yes, {sir}, 2028 is a leap year.' }],
    ['is two thousand and twenty eight a leap year', { say: 'Yes, {sir}, 2028 is a leap year.' }],
    ['is 2000 a leap year', { say: 'Yes, {sir}, 2000 was a leap year.' }],
    ['is 1900 a leap year', { say: 'No, {sir}, 1900 was not a leap year.' }],
    ['is 2100 a leap year', { say: 'No, {sir}, 2100 is not a leap year.' }],
    ['was 2024 a leap year', { say: 'Yes, {sir}, 2024 was a leap year.' }],
    ['which quarter of the year', { say: 'We are in the fourth quarter of the year, {sir}.' }],
    ['what day of the year is it', { say: 'Today is day 280 of 365, {sir}.' }],
    ['how many days are left in this year', { say: 'There are 85 days left in this year, {sir}.' }],
    ['how many days are left in this month', { say: 'There are 24 days left in October, {sir}.' }],
    ['how many days does February have', { say: 'February has 28 days in 2026, {sir}.' }],
    ['how many days does febuary 2028 have', { say: 'February 2028 has 29 days, {sir}.' }],
    ['how many days does this month have', { say: 'October has 31 days, {sir}.' }],
    ['how many days are in April', { say: 'April has 30 days, {sir}.' }],
    ['what weekday will 14 May 2027 be', { say: 'That will be Friday 14 May 2027, {sir}.' }],
    ['what day is the 3rd of June', { say: 'That will be Thursday 3 June 2027, {sir}.' }],
    ['what day is 25 December', { say: 'That will be Friday 25 December 2026, {sir}.' }],
    ['what day was 29 February 2024', { say: 'That was Thursday 29 February 2024, {sir}.' }],
    ['what day is the 29th of February', { say: 'That will be Tuesday 29 February 2028, {sir}.' }],
    ['what day is 7 October 2026', { say: 'That is today, Wednesday 7 October 2026, {sir}.' }],
    ['how old is someone born in 1990 this year', { say: 'Someone born in 1990 turns 36 this year, {sir}.' }],
    ['how old is someone born in nineteen ninety', { say: 'Someone born in 1990 turns 36 this year, {sir}.' }],

    // Sums and maths (20)
    ['add 19 and 24 together', { as: 'what is 19 plus 24' }],
    ['add nineteen and twenty four together', { as: 'what is 19 plus 24' }],
    ['take 18 away from 50', { as: 'what is 50 minus 18' }],
    ['subtract 7 from 20', { as: 'what is 20 minus 7' }],
    ['multiply 6 by 7', { as: 'what is 6 times 7' }],
    ['6 multiplied by 7', { as: 'what is 6 times 7' }],
    ['divide 84 by 12', { as: 'what is 84 divided by 12' }],
    ['half of 90', { as: 'what is 90 divided by 2' }],
    ['a third of 60', { as: 'what is 60 divided by 3' }],
    ['a quarter of 80', { as: 'what is 80 divided by 4' }],
    ['double 45', { as: 'what is 45 times 2' }],
    ["what's 15 percent off 80", { say: '15 percent off 80 is 68, {sir}.' }],
    ['what is 20 per cent of 150', { say: '20 percent of 150 is 30, {sir}.' }],
    ['square root of 81', { say: 'The square root of 81 is 9, {sir}.' }],
    ['square root of 2', { say: 'The square root of 2 is 1.41, {sir}.' }],
    ['5 squared', { say: '5 squared is 25, {sir}.' }],
    ['3 cubed', { say: '3 cubed is 27, {sir}.' }],
    ['the average of 4, 8 and 12', { say: 'The average is 8, {sir}.' }],
    ['the average of 1, 2 and 4', { say: 'The average is 2.33, {sir}.' }],
    ['round 3.678 to two decimals', { say: '3.678 rounded to 2 decimal places is 3.68, {sir}.' }],
    ['round 3.501 to two decimals', { say: '3.501 rounded to 2 decimal places is 3.5, {sir}.' }],
    ['round 3.678 to the nearest whole number', { say: '3.678 rounded to the nearest whole number is 4, {sir}.' }],

    // Units and time units (12)
    ['how many miles is 10 kilometres', { as: '10 km in miles' }],
    ['how many grams is 2 kilograms', { as: '2 kg in grams' }],
    ['how many feet is 3 metres', { as: '3 m in feet' }],
    ['convert 20 celcius to farenheit', { as: '20 celsius in fahrenheit' }],
    ['ten km in miles', { as: '10 km in miles' }],
    ['how many pints is 2 litres', { as: '2 litres in pints' }],
    ["what's 5 feet 10 in centimetres", { say: '5 feet 10 inches is 177.8 centimetres, {sir}.' }],
    ['what is five feet ten in metres', { say: '5 feet 10 inches is 1.78 metres, {sir}.' }],
    ['how many minutes in 3 hours', { say: 'There are 180 minutes in 3 hours, {sir}.' }],
    ['how many seconds in a day', { say: 'There are 86400 seconds in a day, {sir}.' }],
    ['how many hours in a week', { say: 'There are 168 hours in a week, {sir}.' }],
    ['how many hours in a weak', { say: 'There are 168 hours in a week, {sir}.' }],

    // Hide (3)
    ['could you step out of sight for now', { as: 'stay hidden' }],
    ['get out of sight', { as: 'stay hidden' }],
    ['please step out of site Alfred', { as: 'stay hidden' }],

    // Letters and words (9)
    ['how do you spell necessary', { say: 'Necessary is spelled N-E-C-E-S-S-A-R-Y, {sir}.' }],
    ['how do you spell necessary please', { say: 'Necessary is spelled N-E-C-E-S-S-A-R-Y, {sir}.' }],
    ['how do you spell please', { say: 'Please is spelled P-L-E-A-S-E, {sir}.' }],
    ['how many letters are in elephant', { say: 'There are 8 letters in elephant, {sir}.' }],
    ['how many letters are in the word cat', { say: 'There are 3 letters in cat, {sir}.' }],
    ['count the words in: the quick brown fox jumps', { say: 'There are 5 words in that text, {sir}.' }],
    ['count the words in: hello', { say: 'There is 1 word in that text, {sir}.' }],
    ['reverse the word garden', { say: 'Garden backwards is nedrag, {sir}.' }],
    ['what is garden backwards', { say: 'Garden backwards is nedrag, {sir}.' }],
  ];

  for (const [input, expected] of cases) {
    it('understands: ' + input, () => {
      assert.deepEqual(ask(input, NOW, () => 0.5), expected);
    });
  }

  it('understands fun prompts with deterministic randomness', () => {
    assert.deepEqual(ask('do you know any good jokes', NOW, () => 0.5), { as: 'tell me a joke' });
    assert.deepEqual(ask('tell a quick joke if you have one', NOW, () => 0.5), { as: 'tell me a joke' });
    assert.deepEqual(ask('roll a dice', NOW, () => 0.5), { as: 'roll a dice' });
    assert.deepEqual(ask('roll a dye', NOW, () => 0.5), { as: 'roll a dice' });
    assert.deepEqual(ask('roll a twenty sided die', NOW, () => 0.5), { say: 'You rolled 11 on a 20-sided die, {sir}.' });
    assert.deepEqual(ask('roll a d20', NOW, () => 0), { say: 'You rolled 1 on a 20-sided die, {sir}.' });
    assert.deepEqual(ask('roll a d20', NOW, () => 0.999), { say: 'You rolled 20 on a 20-sided die, {sir}.' });
    assert.deepEqual(ask('roll two dice', NOW, seq([0.2, 0.7])), { say: 'You rolled 2 and 5, making 7, {sir}.' });
    assert.deepEqual(ask('roll to dice', NOW, seq([0.0, 0.99])), { say: 'You rolled 1 and 6, making 7, {sir}.' });
    assert.deepEqual(ask('roll three dice', NOW, seq([0.0, 0.5, 0.99])), { say: 'You rolled 1, 4 and 6, making 11, {sir}.' });
    assert.deepEqual(ask('pick a number between 1 and 10', NOW, () => 0.6), { say: 'I pick 7, {sir}.' });
    assert.deepEqual(ask('pick one: tea or coffee', NOW, () => 0.1), { say: 'I would go with tea, {sir}.' });
    assert.deepEqual(ask('pick one: tea or coffee', NOW, () => 0.8), { say: 'I would go with coffee, {sir}.' });
    assert.deepEqual(ask('choose between the red one and the blue one', NOW, () => 0.8), { say: 'I would go with the blue one, {sir}.' });
    assert.deepEqual(ask('yes or no', NOW, () => 0.2), { say: 'I say yes, {sir}.' });
    assert.deepEqual(ask('make a decision for me', NOW, () => 0.8), { say: 'I say no, {sir}.' });
  });
});

describe('core/everyday - leap years and ends of months', () => {
  it('handles leap day 29 February 2028', () => {
    const leapDay = new Date(2028, 1, 29, 12, 0, 0);
    assert.deepEqual(ask('is it a leap year', leapDay), { say: 'Yes, {sir}, 2028 is a leap year.' });
    assert.deepEqual(ask('how many days does February have', leapDay), { say: 'February has 29 days in 2028, {sir}.' });
    assert.deepEqual(ask('how many days are left in this month', leapDay), { say: 'This is the last day of February, {sir}.' });
    assert.deepEqual(ask('what day of the year is it', leapDay), { say: 'Today is day 60 of 366, {sir}.' });
    assert.deepEqual(ask('how many days are left in this year', leapDay), { say: 'There are 306 days left in this year, {sir}.' });
    assert.deepEqual(ask('which quarter of the year', leapDay), { say: 'We are in the first quarter of the year, {sir}.' });
  });

  it('handles 28 February in leap vs non-leap years', () => {
    const feb28Leap = new Date(2028, 1, 28, 12, 0, 0);
    const feb28Common = new Date(2026, 1, 28, 12, 0, 0);
    assert.deepEqual(ask('how many days are left in this month', feb28Leap), { say: 'There is 1 day left in February, {sir}.' });
    assert.deepEqual(ask('how many days are left in this month', feb28Common), { say: 'This is the last day of February, {sir}.' });
  });

  it('handles ends of 30-day and 31-day months and year end', () => {
    const oct30 = new Date(2026, 9, 30, 12, 0, 0);
    const oct31 = new Date(2026, 9, 31, 12, 0, 0);
    const apr30 = new Date(2026, 3, 30, 12, 0, 0);
    const dec30 = new Date(2026, 11, 30, 12, 0, 0);
    const dec31 = new Date(2026, 11, 31, 23, 59, 0);
    const dec31Leap = new Date(2028, 11, 31, 12, 0, 0);

    assert.deepEqual(ask('how many days are left in this month', oct30), { say: 'There is 1 day left in October, {sir}.' });
    assert.deepEqual(ask('how many days are left in this month', oct31), { say: 'This is the last day of October, {sir}.' });
    assert.deepEqual(ask('how many days are left in this month', apr30), { say: 'This is the last day of April, {sir}.' });
    assert.deepEqual(ask('which quarter of the year', apr30), { say: 'We are in the second quarter of the year, {sir}.' });
    assert.deepEqual(ask('how many days are left in this year', dec30), { say: 'There is 1 day left in this year, {sir}.' });
    assert.deepEqual(ask('how many days are left in this year', dec31), { say: 'This is the last day of the year, {sir}.' });
    assert.deepEqual(ask('what day of the year is it', dec31), { say: 'Today is day 365 of 365, {sir}.' });
    assert.deepEqual(ask('what day of the year is it', dec31Leap), { say: 'Today is day 366 of 366, {sir}.' });
  });
});

describe('core/everyday - sentences that must return null', () => {
  const nullCases = [
    // Prompt examples (16)
    'what time did the Romans have dinner',
    'what is the date of the battle of Hastings',
    'how many days did it take to build the bridge',
    'add milk and eggs to my list',
    'take the bins out',
    'half of my friends like tea',
    'pick up the parcel',
    'roll up the carpet',
    'how do you spell trouble in a relationship',
    'I am 5 feet tall',
    'what year did the war end',
    'remind me in a third of an hour',
    'how old is the universe',
    'count on me',
    'double check my calendar',
    'the time of my life',

    // Sunrise and weather (6)
    'when is sunrise',
    'what time is sunrise today',
    'when is sunset',
    'what is the weather like today',
    'is it going to rain this afternoon',
    'check the weather forecast',

    // Lists, reminders, calendar, email, files, music, volume, monitors (16)
    'show my shopping list',
    'add bread to my lists',
    'set a reminder for Friday',
    'what reminders do I have',
    'what is on my calendar tomorrow',
    'add an appointment for 3 pm',
    'check my email please',
    'read my latest emails',
    'open the files in my folder',
    'find the document from Monday',
    'play some music',
    'skip this song',
    'turn up the volume',
    'mute the volume right now',
    'switch off the second monitor',
    'move this to the other screen',

    // Normal chat and AI questions (18)
    'what is the capital of France',
    'who wrote Hamlet',
    'why is the sky blue',
    'how does gravity work',
    'tell me a story about a fox',
    'good morning Alfred',
    'thank you very much',
    'how are you doing today',
    'what time is my train',
    'what time does the shop close',
    'what day is Easter',
    'how old are you',
    'how old is the Eiffel Tower',
    'that was a joke',
    'are you joking with me',
    'roll with the punches',
    'pick me up at five',
    'choose wisely my friend',

    // Edge cases, partial phrases, invalid dates, incompatible units (14)
    'yes or no, do you like pizza',
    'reverse the car into the drive',
    'reverse parking is hard',
    'spell check this paragraph',
    'how many letters are in the alphabet',
    'count the words in:',
    'double or nothing',
    'a quarter past three',
    'square root of the problem',
    'the average person walks a lot',
    'round the corner to the shop',
    '10 km in litres',
    'what day is 31 February 2026',
    'what day is 29 February 2027',
    '',
    '   ',
    'um hey Alfred please',
  ];

  for (const input of nullCases) {
    it('returns null for: ' + JSON.stringify(input), () => {
      assert.equal(ask(input, NOW, () => 0.5), null);
    });
  }

  it('returns null for non-string inputs', () => {
    assert.equal(ask(null, NOW), null);
    assert.equal(ask(undefined, NOW), null);
    assert.equal(ask(42, NOW), null);
  });
});
