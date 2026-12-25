import type { Card, Suit } from "./deck.ts";

/*
 * What to do about each card, [upright, reversed]. The first words are the
 * step, big and short under "Do this next"; the line after them is how, and
 * stands with the card itself in the player. They used to be one sentence that
 * was on the page twice, and half of them only said the card's straight line
 * (voice.ts) again. So: a step no other card has, and a how that is one thing
 * you can really do, in words that are nowhere else on the page. Each has to
 * make sense without the other, since they stand apart. Nothing here is
 * advice about money, health or the law.
 */
type Do = [step: string, how: string];

/** The Majors, 0 to XXI. */
const MAJOR: [Do, Do][] = [
  [["Say yes and start", "Do the first bit today, ready or not."], ["Look before you leap", "Ask the one question you've been putting off."]],
  [["Use what you've got", "Pick one goal and give it an hour today."], ["Finish one thing first", "Choose the one that matters and leave the rest for next week."]],
  [["Trust your gut", "Sleep on it, and see what you still think in the morning."], ["Say what you know", "Tell one person you trust, in one plain sentence."]],
  [["Look after what's growing", "Give a little time to a project, a person or yourself."], ["Give everyone some room", "Let them sort the small stuff, and have an evening to yourself."]],
  [["Set your rules", "Write down what's a yes and what's a no, then tell people."], ["Let somebody else decide", "Pick something small, hand it over and don't check on it."]],
  [["Take the proven route", "Follow the steps as they're written this time. No shortcuts."], ["Question the old rule", "Ask who the rule is for. If nobody knows, drop it."]],
  [["Choose, then commit", "Ask which one you'd be proud of in a year."], ["Have the honest talk", "Say your side first, then really listen to theirs."]],
  [["Pick a direction and push", "Do the hard part first, every day this week."], ["Stop forcing it", "Write down where you want to end up before you do any more."]],
  [["Stay calm and keep at it", "When they push, breathe out and say it once, kindly."], ["Rebuild your confidence", "Start with something you know you're good at."]],
  [["Take some time alone", "Block out an evening, and don't explain it to anyone."], ["Let somebody in", "Say yes to the next invite, even for an hour."]],
  [["Be ready to move", "Clear the small jobs now, so your hands are free."], ["Change the plan", "Keep the part that still works and let the rest go."]],
  [["Be fair, and be honest", "Get the facts straight, and say which part was yours."], ["Put it right", "Fix your own part first, then ask them to fix theirs."]],
  [["Wait before you act", "Ask how it looks from the other side of the table."], ["Stop waiting", "Give yourself until Friday, then go with what you know."]],
  [["Let it end", "Clear it out properly, so there's room for what's next."], ["Take the first step out", "Give back, delete or box up one thing that keeps you there."]],
  [["Go steady", "Meet them in the middle, even if you could win."], ["Cut one thing this week", "Look for what takes the most and gives the least."]],
  [["Break one small habit", "Find something you do without thinking, and skip it for a week."], ["Keep it up", "Tell a friend, so somebody's cheering you on."]],
  [["Let the shaky part go", "Keep what's solid, and don't rebuild it the same way."], ["Get in first", "Say it or fix it now, while it's still your choice."]],
  [["Keep the faith", "Choose one small hope for this month and look after yourself."], ["Go back to what you love", "Twenty minutes this week on something that's just for fun."]],
  [["Check before you believe it", "Ask the person, not your imagination."], ["Look at it again", "Go back over what confused you. It'll read differently now."]],
  [["Go for it, and enjoy it", "Don't play it down: tell somebody today."], ["Stay hopeful, stay real", "Enjoy the good bit without waiting for perfect."]],
  [["Answer the call", "Say it out loud today, so it's real."], ["Let yourself off", "Say to yourself what you'd say to a friend, then carry on."]],
  [["Mark the finish", "Do something nice about it before you start the next thing."], ["Close the last loop", "Do the boring bit you've been leaving. It won't take long."]],
];

/** The Minors, Ace to King. */
const MINOR: Record<Suit, [Do, Do][]> = {
  Wands: [
    [["Start it today", "Do the messy first version before you tell anyone."], ["Don't wait for the mood", "Set a timer for ten minutes and see."]],
    [["Choose where you're going", "Write the first three steps, then do number one."], ["Take one real risk", "Something small will do: book it, send it or say it."]],
    [["Follow up", "Nudge the replies you're waiting on, and plan for a yes."], ["Plan for it being late", "Get on with the next bit while you wait."]],
    [["Have people round", "No need for a theme. Toast and good company will do."], ["Sort home out first", "Fix the one thing that's annoying everybody."]],
    [["Raise your game", "Borrow the best idea in the room and make yours better."], ["Clear the air", "Say your piece once, and leave the old stuff out of it."]],
    [["Share your good news", "When they say well done, just say thank you."], ["Do it without telling anyone", "Keep it quiet for a week and see if you still like it."]],
    [["Stand your ground", "Say no once, clearly, and leave it there."], ["Choose what matters most", "Keep that one, and let somebody else win the rest."]],
    [["Answer it now", "Short replies are fine. Quick beats perfect here."], ["Sort the pile", "Three for today, the rest on a list you can ignore."]],
    [["One last push", "Cancel something small and use the time on this."], ["Call for backup", "Tell one person exactly what they could take off you."]],
    [["Hand something over", "Go down the list: do it, drop it or give it away."], ["Stop doing their jobs", "Ask whose it really is, then leave it with them."]],
    [["Try it out", "Give it one afternoon before you buy all the kit."], ["Put a date on it", "If nobody will name a day, let it go."]],
    [["Go after it", "Check the dates and the costs, then go."], ["Take your time", "One job, done properly, and checked before it goes out."]],
    [["Put your name forward", "Ask for what you want before you talk yourself out of it."], ["Say no to something", "A short no is fine. You don't owe a reason."]],
    [["Take the lead", "Say where you're all going and who does what."], ["Ask what they think", "Let everybody finish before you give your view."]],
  ],
  Cups: [
    [["Open up a little", "Say the nice thing you've been thinking."], ["Say how you really are", "Write it down first if that's easier."]],
    [["Give as good as you get", "Do one small thing for them without being asked."], ["Even things out", "Say what you need this week, and ask what they need."]],
    [["See your friends", "Get a date in the diary before everyone's busy again."], ["Have a quiet one", "Skip the next night out, and don't ask what you missed."]],
    [["Look at the offer again", "Read it as if it came this morning."], ["Follow your curiosity", "Go along to the thing you keep looking up."]],
    [["Count what's left", "Have a proper cry first if you need one."], ["Let it be over", "Drop the grudge, even the one against yourself."]],
    [["Ring an old friend", "Do something you loved when you were ten."], ["Come back to today", "Write down what it taught you, then close the album."]],
    [["Cut the list down", "Cross off anything you wouldn't do this month."], ["Just choose", "Flip a coin. You'll know which side you wanted."]],
    [["Walk away kindly", "Say thanks for the good part, and shut the door gently."], ["Make up your mind", "List what would have to change for you to stay."]],
    [["Enjoy it", "No looking for the catch. Order the pudding."], ["Ask what you really want", "Picture having it. Is it still exciting on a Tuesday?"]],
    [["Be with your people", "Phones in a drawer, everybody round one table."], ["Bring up the awkward thing", "Pick a calm moment and start with something kind."]],
    [["Make something", "A song, a cake, a silly card. It doesn't have to be good."], ["Tell them", "Short and plain. They can't guess."]],
    [["Go first", "Invite them, pitch it or send it, and mean it."], ["Look for the proof", "Watch what they do for two weeks, not what they promise."]],
    [["Ask how they really are", "Ask one more question, and don't try to mend it."], ["Care from a step back", "You can love them without carrying it all."]],
    [["Keep your cool", "Wait ten minutes before you answer the hard one."], ["Ask for it plainly", "Say what you want, and let them say no."]],
  ],
  Swords: [
    [["Put it in one sentence", "If it needs a second paragraph, it isn't clear yet."], ["Hold off deciding", "Find out the two things you don't know yet."]],
    [["Make the call", "Try each one on for a day. One of them feels lighter."], ["Use the new facts", "Read it once more, pick a side and tell them."]],
    [["Talk to someone about it", "Pick the friend who listens, not the one who fixes."], ["Let it get easier", "Do one thing you've missed doing."]],
    [["Get an early night", "Phone in another room, alarm off if you can."], ["Take the day off", "Pick the date now and tell whoever needs to know."]],
    [["Let this one go", "Ask if you'll care in a month. If not, leave it there."], ["Make amends", "Keep it short, and don't bring up what they did."]],
    [["Keep moving on", "Don't turn back for what you can't fix."], ["Put one thing behind you", "Delete the thread, return the jumper, close the book."]],
    [["Keep it above board", "Get it in writing, and keep your own side clean."], ["Own up", "Tell them before somebody else does."]],
    [["Find one way out", "Ask a friend what they'd do. They can see the door."], ["Don't stop now", "Do the thing you couldn't have done last month."]],
    [["Get it out of your head", "Talk it through with someone at breakfast. It'll be smaller."], ["Let people help", "Say yes please to the next offer."]],
    [["Call it done", "Eat something, sleep, and start again tomorrow."], ["Go at your own pace", "Do half of what you used to. It still counts."]],
    [["Do your research", "Read past the headline and ask who says so."], ["Leave it in drafts", "Read it again tomorrow. If it's still true, send it."]],
    [["Speak up", "Tell them, not everybody else."], ["Count to ten", "Wait until you can say it in half the words."]],
    [["Draw the line", "Say what you will do and what you won't."], ["Say it kindly", "Start with what you like about it."]],
    [["Weigh it up on paper", "For on one side, against on the other, then add it up."], ["Play fair", "If you'd hate it done to you, leave it out."]],
  ],
  Pentacles: [
    [["Take the offer seriously", "Fill in the form or make the phone call this week."], ["Get your papers in order", "Find what's missing today, before somebody asks you for it."]],
    [["Pick your top two", "Do the two that matter and let the rest wobble."], ["Drop a commitment", "Choose the one you'd be relieved to lose."]],
    [["Show someone your work", "Get a second pair of eyes on it before it goes out."], ["Get everyone in one room", "Agree who does what, and by when."]],
    [["Save a little, spend a little", "Put some by, then buy the good bread."], ["Treat somebody", "Buy somebody something small, and don't keep count."]],
    [["Ask for help", "One message, one person, today."], ["Say yes to the help", "Let them do it their way, and say thank you."]],
    [["Share what you can", "Give a bit, and let people give back."], ["Ask what they want for it", "If you can't get a straight answer, say no thanks."]],
    [["Give it another month", "Put a day in the diary to check on it, and not before."], ["Put your time elsewhere", "Back the thing that's already working."]],
    [["Keep practising", "Twenty minutes a day beats a whole Sunday."], ["Send it as it is", "Nobody else can see the bit you're fixing."]],
    [["Spend some of it on you", "Buy the thing you'll use every day, not just once."], ["Stop trying to impress", "Wear the old coat and see who still turns up."]],
    [["Think ten years ahead", "Do one thing this month that future you will thank you for."], ["Have the money talk", "Numbers on the table, phones away, nobody shouting."]],
    [["Learn it properly", "Find one good teacher, book or class, and stick with it."], ["Get it over with", "Give it ten minutes before you look at your phone again."]],
    [["Stick to the routine", "Same time, same place, no drama."], ["Try a new way home", "Change one little thing and the rest wakes up."]],
    [["Look after the basics", "Food, sleep, a tidy table and the post opened."], ["Look after yourself", "Have the bath before you do the washing up."]],
    [["Take the safe option", "Boring is good this time."], ["Let yourself change your mind", "Changing course isn't losing. You just know more now."]],
  ],
};

/** The card's step and how to do it, for how it fell. */
export function todoOf(card: Card, reversed: boolean): { step: string; how: string } {
  const pair = card.arcana === "major" ? MAJOR[card.number] : MINOR[card.suit as Suit]?.[card.number - 1];
  const [step, how] = pair ? pair[reversed ? 1 : 0] : ["", ""];
  return { step, how };
}
