// Two rivals talking to each other on the grid, and the drivers without a story on the podium. Pure data.
import type { RivalId } from '../grudge';
import type { Lines, Place } from './voice';

export interface Exchange {
  a: RivalId;
  says: string;
  b: RivalId;
  answers: string;
}
const x = (a: RivalId, says: string, b: RivalId, answers: string): Exchange => ({ a, says, b, answers });

export const EXCHANGES: readonly Exchange[] = [
  x('roxy', 'Silas! Still ironing your gloves?', 'silas', 'Yes. It shows.'),
  x('silas', 'Please keep a distance of two metres.', 'roxy', 'Two what?'),
  x('roxy', 'Your bumper looks lonely, Silas!', 'silas', 'It prefers to be alone.'),
  x('silas', 'You still owe me a door, Miss Vance.', 'roxy', 'Pick one from the pile!'),
  x('roxy', 'Come out of the bushes, fox!', 'wren', 'Which bush? I am in all of them!'),
  x('wren', 'Roxy, there is a leaf on your truck.', 'roxy', 'That is the only soft part of it.'),
  x('wren', 'Bruno looks tired today.', 'roxy', 'Say that to his bumper!'),
  x('juno', 'Roxy! I love the sticker on your truck!', 'roxy', 'WHAT sticker?'),
  x('roxy', 'Turn that noise down!', 'juno', 'WHAT? I CANNOT HEAR YOU!'),
  x('juno', 'Race you to the first corner, Roxy!', 'roxy', 'Bring a helmet for your car!'),
  x('greta', 'Did you eat your soup, Roxy?', 'roxy', 'Yes, Greta.'),
  x('roxy', 'Your exhaust is fixed, Greta!', 'greta', 'Thank you, dear. Now move.'),
  x('greta', 'No bumping today, Roxy.', 'roxy', 'Not even a small one?'),
  x('silas', 'Mr Tully, the road is over here.', 'wren', 'That is what THEY want you to think.'),
  x('wren', 'What time is it, Silas?', 'silas', 'Time you bought a watch.'),
  x('wren', 'I drew you a map, Silas!', 'silas', 'This is a drawing of a badger.'),
  x('juno', 'Silas! Dance with me at the finish!', 'silas', 'I have a meeting. With a wall.'),
  x('silas', 'Your music is 2 beats too fast.', 'juno', 'You COUNTED! You like it!'),
  x('juno', 'Smile, Silas! One, two, three!', 'silas', 'I am smiling.'),
  x('greta', 'Sit up straight, Silas.', 'silas', 'I am sitting straight, Mrs Morholt.'),
  x('silas', 'Good evening, Greta. You look quick.', 'greta', 'Flattery is worth no seconds, dear.'),
  x('greta', 'Still using my old stopwatch, Silas?', 'silas', 'It has never been wrong.'),
  x('juno', 'Wren! Are you lost again?', 'wren', 'No! Where am I?'),
  x('wren', 'Psst, Juno. Too loud. The owls.', 'juno', 'THE OWLS LOVE IT!'),
  x('wren', 'Loser cooks tonight?', 'juno', 'NOT mushrooms again!'),
  x('greta', 'There is a pie in the bushes, Wren.', 'wren', 'I know! It was very good!'),
  x('greta', 'Zip up, Wren. It is cold in a hedge.', 'wren', 'Not in MY hedge!'),
  x('wren', 'Greta, how do you know that path?', 'greta', 'I was young and it was dark, dear.'),
  x('juno', 'Greta! You are my hero!', 'greta', 'Speak up, dear. No, do not.'),
  x('greta', 'Put on a jacket, Juno.', 'juno', 'My jacket has SPEAKERS!'),
  x('juno', 'Granny, wait for me!', 'greta', 'I will wait at the finish, dear.'),
];

/** By temper, as in podium/acts.ts: 0 cheerful, 1 cool, 2 shy. */
export const FILLER_LINES: ReadonlyArray<Readonly<Record<Place, Lines>>> = [
  {
    1: ['We did it! Mum, look!', 'Best day EVER!', 'I am going to frame this!', 'Can I keep the step too?', 'I never win! I WIN!'],
    2: ['Second! I will take it!', 'What a race! Did you see that jump?', 'So much mud! So much fun!', 'Silver! My cat will love it!'],
    3: ['On the podium! ME!', 'Third is my lucky number!', 'I waved at everybody. Twice.', 'I am so happy I forgot to brake!'],
  },
  {
    1: ['As expected.', 'Easy.', 'Next question.', 'The road and I understand each other.', 'I did not even sweat.'],
    2: ['I had one more gear. Did not need it.', 'Close. I like close.', 'Next time.', 'Second looks good on me.'],
    3: ['Cool step.', 'I was saving the tyres.', 'Third. Still stylish.', 'Good enough for today.'],
  },
  {
    1: ['Oh. Is this for me?', 'I just drove. And then it was over.', 'Thank you. Can I go now?', 'I do not know what to say. So, um.', 'Everybody is looking.'],
    2: ['That is higher than I thought.', 'I am happy here. Really.', 'Sorry for passing so many of you.', 'Is my zip open?'],
    3: ['I will stand at the edge, if that is all right.', 'I did not fall off. That is good.', 'My first bronze. It is warm.', 'Hello. Sorry. Hello.'],
  },
];
