"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ask, words, say } = require("../core/desk");

const KNOWN_APPS = new Set(["discord", "firefox", "slack", "spotify", "vs code"]);
const opts = { known: (name) => KNOWN_APPS.has(name) };

test("ask: learns full three-monitor sentences in many styles", () => {
  assert.deepEqual(
    ask("left is my TV, middle is my social media and discord, and right is my main work one", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["tv"], apps: [] },
        { of: "middle", main: false, names: ["social media"], apps: ["discord"] },
        { of: "right", main: true, names: ["work"], apps: [] }
      ]
    }
  );

  assert.deepEqual(
    ask("the left monitor is for the TV and the right one is for work", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["tv"], apps: [] },
        { of: "right", main: false, names: ["work"], apps: [] }
      ]
    }
  );

  assert.deepEqual(
    ask("my TV is on the left, discord goes in the middle and work is on the right", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["tv"], apps: [] },
        { of: "middle", main: false, names: [], apps: ["discord"] },
        { of: "right", main: false, names: ["work"], apps: [] }
      ]
    }
  );

  assert.deepEqual(
    ask("I use the left screen for films, the middle one for chat and discord and the right one for coding", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["films"], apps: [] },
        { of: "middle", main: false, names: ["chat"], apps: ["discord"] },
        { of: "right", main: false, names: ["coding"], apps: [] }
      ]
    }
  );

  assert.deepEqual(
    ask("remember: left TV, middle social, right work", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["tv"], apps: [] },
        { of: "middle", main: false, names: ["social"], apps: [] },
        { of: "right", main: false, names: ["work"], apps: [] }
      ]
    }
  );
});

test("ask: learns single monitor when monitor word and for/belongs/goes are present", () => {
  assert.deepEqual(
    ask("discord belongs on the middle monitor", opts),
    {
      op: "learn",
      list: [{ of: "middle", main: false, names: [], apps: ["discord"] }]
    }
  );

  assert.deepEqual(
    ask("the middle monitor is for discord and social media", opts),
    {
      op: "learn",
      list: [{ of: "middle", main: false, names: ["social media"], apps: ["discord"] }]
    }
  );

  assert.deepEqual(
    ask("firefox goes on the left screen", opts),
    {
      op: "learn",
      list: [{ of: "left", main: false, names: [], apps: ["firefox"] }]
    }
  );

  assert.deepEqual(
    ask("the right display is for coding and terminal", opts),
    {
      op: "learn",
      list: [{ of: "right", main: false, names: ["coding", "terminal"], apps: [] }]
    }
  );
});

test("ask: handles clumsy speech to text without commas", () => {
  assert.deepEqual(
    ask("left is my TV middle is my social media and discord and right is my main work one", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["tv"], apps: [] },
        { of: "middle", main: false, names: ["social media"], apps: ["discord"] },
        { of: "right", main: true, names: ["work"], apps: [] }
      ]
    }
  );

  assert.deepEqual(
    ask("Alfred, uh, just so you know, my left is TV and then middle is chat and then right is my main work one", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["tv"], apps: [] },
        { of: "middle", main: false, names: ["chat"], apps: [] },
        { of: "right", main: true, names: ["work"], apps: [] }
      ]
    }
  );

  assert.deepEqual(
    ask("on the left is my TV and on the right is work", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["tv"], apps: [] },
        { of: "right", main: false, names: ["work"], apps: [] }
      ]
    }
  );

  assert.deepEqual(
    ask("left one's for TV, centre one's for chat, right one's for coding", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["tv"], apps: [] },
        { of: "middle", main: false, names: ["chat"], apps: [] },
        { of: "right", main: false, names: ["coding"], apps: [] }
      ]
    }
  );

  assert.deepEqual(
    ask("so remember that left hand side is television and right hand side is gaming", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["tv"], apps: [] },
        { of: "right", main: false, names: ["gaming"], apps: [] }
      ]
    }
  );
});

test("ask: handles main-only, mixed order, partial valid, edge words, and custom names", () => {
  assert.deepEqual(
    ask("left is TV and right is my main one", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["tv"], apps: [] },
        { of: "right", main: true, names: [], apps: [] }
      ]
    }
  );

  assert.deepEqual(
    ask("my TV is on the left and the right monitor is for work", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["tv"], apps: [] },
        { of: "right", main: false, names: ["work"], apps: [] }
      ]
    }
  );

  assert.deepEqual(
    ask("the left monitor is for TV and discord goes in the middle", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["tv"], apps: [] },
        { of: "middle", main: false, names: [], apps: ["discord"] }
      ]
    }
  );

  assert.deepEqual(
    ask("left is TV, middle is broken, right is work", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["tv"], apps: [] },
        { of: "right", main: false, names: ["work"], apps: [] }
      ]
    }
  );

  assert.deepEqual(
    ask("the left monitor is for my gaming stuff and the right screen is for a music monitor", opts),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["gaming"], apps: [] },
        { of: "right", main: false, names: ["music"], apps: [] }
      ]
    }
  );

  assert.deepEqual(
    ask("left is studio and right is drafts", { names: ["studio"] }),
    {
      op: "learn",
      list: [
        { of: "left", main: false, names: ["studio"], apps: [] },
        { of: "right", main: false, names: ["drafts"], apps: [] }
      ]
    }
  );
});

test("ask: recognizes home, tell, and drop operations", () => {
  // Home
  assert.deepEqual(ask("put everything in its place", opts), { op: "home" });
  assert.deepEqual(ask("put my windows where they belong", opts), { op: "home" });
  assert.deepEqual(ask("everything to its place please", opts), { op: "home" });
  assert.deepEqual(ask("tidy my monitors", opts), { op: "home" });
  assert.deepEqual(ask("Alfred, tidy up my screens please", opts), { op: "home" });

  // Tell
  assert.deepEqual(ask("what are my monitors for", opts), { op: "tell" });
  assert.deepEqual(ask("what do you know about my monitors", opts), { op: "tell" });
  assert.deepEqual(ask("which monitor is for what", opts), { op: "tell" });
  assert.deepEqual(ask("Alfred, what are my screens for?", opts), { op: "tell" });

  // Drop
  assert.deepEqual(ask("discord does not belong on the middle any more", opts), { op: "drop", app: "discord" });
  assert.deepEqual(ask("forget where discord goes", opts), { op: "drop", app: "discord" });
  assert.deepEqual(ask("Firefox doesn't belong on the left monitor anymore", opts), { op: "drop", app: "firefox" });
  assert.deepEqual(ask("Alfred, forget where slack belongs", opts), { op: "drop", app: "slack" });
  assert.deepEqual(ask("forget where VS Code goes", opts), { op: "drop", app: "vs code" });
});

test("ask: returns null for commands, questions, talk, politics, idioms, and bad names", () => {
  const mustBeNull = [
    // Commands
    "put discord on the left monitor and firefox on the right one",
    "move firefox to the right screen",
    "please put slack on the middle monitor",
    "open discord on the left screen and spotify on the right",
    // Questions
    "is discord on the left",
    "what is on the right",
    "which window is on the left monitor?",
    "are my work files on the right screen?",
    // Directions and everyday talk
    "turn left and then right",
    "the left is broken and the right is fine",
    "the bank is on the left and the shop is on the right",
    "the fork is on the left and the knife is on the right",
    // Politics
    "the left is for higher taxes and the right is for lower ones",
    "the left wants bigger budgets and the right wants smaller ones",
    // Lists and reminders
    "remind me to check the left door and the right gate",
    "remember to buy bread on the left and milk on the right",
    "todo: fix left hinge and right lock",
    // Idioms and body parts
    "my left hand hurts",
    "there is one glass left",
    "you are right",
    "right is right",
    // Size, colour, state, number words only
    "the left monitor is big and the right monitor is small",
    "the left screen is black and the right screen is off",
    "the left monitor is too bright and the right monitor is too dark",
    "the left monitor is new and the right monitor is old and dirty",
    "the left monitor is 1 and the right monitor is 2",
    // Single place without monitor word or for/belongs/goes
    "discord is on the middle",
    "left is my TV",
    // Unknown app in drop
    "forget where my keys go",
    // Too short or too many words
    "the left monitor is for a",
    "the left monitor is for very long unmanageable five word purpose"
  ];

  assert.ok(mustBeNull.length >= 22);
  for (const line of mustBeNull) {
    assert.equal(ask(line, opts), null, "expected null for: " + line);
  }
});

test("words: replaces monitor purpose names after prepositions", () => {
  const places = { work: "right", "social media": "middle", tv: "left" };

  assert.equal(words("put discord on my work screen", places), "put discord on the right monitor");
  assert.equal(words("move browser to the social media monitor", places), "move browser to the middle monitor");
  assert.equal(words("open notes on the work one", places), "open notes on the right monitor");
  assert.equal(
    words("move it from my work screen onto the social media display", places),
    "move it from the right monitor onto the middle monitor"
  );
  assert.equal(words("show it in the TV screen", places), "show it in the left monitor");
  assert.equal(words("Put Firefox on my WORK Screen, please!", places), "Put Firefox on the right monitor, please!");

  // Longest name wins over shorter prefix.
  const overlap = { social: "left", "social media": "middle" };
  assert.equal(words("move chat to the social media monitor", overlap), "move chat to the middle monitor");
  assert.equal(words("move chat to the social monitor", overlap), "move chat to the left monitor");

  // Unchanged when rules are not met.
  assert.equal(words("go to work now", places), "go to work now");
  assert.equal(words("on my work desk", places), "on my work desk");
  assert.equal(words("my work screen is neat", places), "my work screen is neat");
  assert.equal(words("put it on the gaming screen", places), "put it on the gaming screen");
  assert.equal(words("put discord on my work screen", {}), "put discord on my work screen");
});

test("say: formats monitor list cleanly", () => {
  assert.equal(
    say([
      { of: "left", main: false, names: ["tv"], apps: [] },
      { of: "middle", main: false, names: ["social media"], apps: ["discord"] },
      { of: "right", main: true, names: ["work"], apps: [] }
    ]),
    "Left: TV. Middle: social media and Discord. Right: work, your main one."
  );

  assert.equal(
    say([{ of: "right", main: true, names: [], apps: [] }]),
    "Right: your main one."
  );

  assert.equal(
    say([{ of: "middle", main: false, names: ["chat", "news"], apps: ["discord", "slack"] }]),
    "Middle: chat, news, Discord and Slack."
  );

  // Sorts left, middle, right.
  assert.equal(
    say([
      { of: "right", main: false, names: ["work"], apps: [] },
      { of: "left", main: false, names: ["tv"], apps: [] }
    ]),
    "Left: TV. Right: work."
  );

  assert.equal(say([]), "");
});
