# Guess

A daily five-letter word game. Find the hidden word in seven tries. After each guess the tiles turn cobalt (right letter, right spot), saffron (right letter, wrong spot) or slate (not in the word).

Play it at https://aniruddha-raje.github.io/guess/

It includes hard mode, streak statistics, a shareable result grid, and light, dark and auto themes. Progress is saved in your browser.

## Run it locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8417
```

## Change the words

- `data/answers.txt`: the daily answers, served in a fixed shuffled order.
- `data/extra_guesses.txt`: extra words accepted as guesses.

After editing either file, rebuild `words.js`. The build also reads the macOS system dictionary at `/usr/share/dict/words` for accepted guesses.

```bash
python3 scripts/build_words.py
```
