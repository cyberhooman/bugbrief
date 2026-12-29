// A small, local multinomial Naive Bayes model. The labelled sentences are ours.
// Classification only sorts existing sentences. It cannot generate unseen claims.
const examples = {
  steps: [
    'I opened the app',
    'I went to checkout',
    'then clicked the submit button',
    'I tapped save once',
    'I signed into my account',
    'I selected a second file',
    'choose a folder',
    'open settings',
    'click on the menu',
    'start a timer',
    'press enter',
    'select the item',
    'scroll down the list',
    'I tried to upload a file',
    'I added a book to the basket',
    'tap the blue button',
    'I dragged a tile',
    'I tried exporting my invoice',
    'change the color',
    'I entered the code',
    'I hit retry',
    'I saved my changes',
    'I switched to another tab',
    'go to the dashboard',
    'refresh the page',
    'After I started a new session',
    'Create a new board',
    'I typed in a name',
    'I returned to the app',
  ],
  observed: [
    'The app crashes',
    'it shows an error',
    'nothing happens',
    'the file is missing',
    'it froze again',
    'The cart is empty',
    'I get a blank page',
    'the page does not update',
    'it suddenly disappears',
    'it never completes',
    'I see two copies',
    'the title is cut off',
    'it keeps loading',
    'the export is blank',
    'my changes are lost',
    'it hangs on a spinner',
    'it redirects to a login page',
    'It sent the same email twice',
    'the notification is duplicated',
    'the first entry is gone',
    'I get an error instead',
    'my receipt still shows the old price',
    'the image looks blurry',
    'only the first page is visible',
    'it resets my choices',
    'the layout breaks on mobile',
    'the results are in the wrong order',
    'no confirmation appeared',
    'it failed to sync',
    'fonts overlap',
    'the save button is disabled',
    'the app closed unexpectedly',
    'I received two receipts for the same order',
  ],
  expected: [
    'I expected a single item',
    'it should show the latest change',
    'the app should save my settings',
    'it was supposed to sync',
    'I want to see the original value',
    'I thought this would save',
    'should be visible',
    'it should not send duplicates',
    'normally the cart stays full',
    'I was expecting it to be saved',
    'it ought to remember my choices',
    'I would expect the right amount',
    'I only wanted to see one record',
    'this should load the page',
    'I expected the file to download',
    'there should be one row',
    'the intended result is a single receipt',
    'we expect it to work',
  ],
  environment: [
    'on my phone',
    'on windows with chrome',
    'Safari on an iPhone',
    'on my desktop in firefox',
    'Android mobile app',
    'using a macbook with macos',
    'Chrome on a laptop',
    'on an iPad',
    'the latest version of the browser',
    'iOS build 120',
    'on Ubuntu',
    'on my tablet',
    'Pixel running Android',
    'web app version 2',
    'I use Edge on Windows',
    'iPhone in landscape mode',
  ],
  frequency: [
    'every single time',
    'this happens sometimes',
    'three times today',
    'I tried twice',
    'only once so far',
    'it is intermittent',
    'I can repeat it every time',
    'two of three attempts',
    'each time I try',
    'it happens occasionally',
    'every other attempt',
    'once yesterday',
    'almost always',
    'it is inconsistent',
    'I can reproduce it',
    'on both attempts',
  ],
  context: [
    'I am not sure why',
    'please help',
    'here is a screenshot',
    'contact me if you need more',
    'hello there',
    'thanks for your help',
    'there is a photo attached',
    'my email is hidden',
    'this is my account',
    'my contact details',
    'some more information',
    'I was in a hurry',
    'see attached',
    'it started last week',
    'support told me to follow up',
    'is this a known issue',
    'I have a question',
    'I used the free plan',
    'I am a new user',
    'the customer mentioned this today',
  ],
}
export type Role = keyof typeof examples
export const roles = Object.keys(examples) as Role[]
function tokens(sentence: string) {
  const words = (sentence.toLowerCase().match(/[a-z]+(?:'[a-z]+)?|\d+/g) ?? []).filter(
    (w) =>
      ![
        'i',
        'am',
        'a',
        'an',
        'the',
        'my',
        'we',
        'in',
        'on',
        'to',
        'for',
        'of',
        'is',
        'it',
        'with',
        'that',
      ].includes(w),
  )
  return [...new Set([...words, ...words.slice(1).map((w, i) => words[i] + ' ' + w)])]
}
const vocab = new Set<string>()
const model = roles.map((role) => {
  const terms = new Map<string, number>()
  let size = 0
  for (const sample of examples[role]) {
    for (const key of tokens(sample)) {
      terms.set(key, (terms.get(key) ?? 0) + 1)
      vocab.add(key)
      size++
    }
  }
  return { role, terms, size }
})
export function predict(sentence: string): Role {
  const keys = tokens(sentence).filter((k) => vocab.has(k))
  if (!keys.length) return 'context'
  const scores = model
    .map(({ role, terms, size }) => ({
      role,
      score: keys.reduce(
        (sum, key) => sum + Math.log(((terms.get(key) ?? 0) + 0.45) / (size + 0.45 * vocab.size)),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score)
  return scores[0].score - scores[1].score > 0.52 ? scores[0].role : 'context'
}
