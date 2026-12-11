# Guess

A five-letter word game you can play as many times as you like. Find the hidden word in seven tries. After each guess the tiles turn jade green (right letter, right spot), saffron (right letter, wrong spot) or slate (not in the word).

Play it at https://aniruddha-raje.github.io/guess/

When a game ends, press Next for a new word; no word repeats until all of them have been played. It includes hard mode, win-streak statistics, a shareable result grid, and dark (the default), light and auto themes. Progress is saved in your browser.

## Run it locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8417
```

## Change the words

- `data/answers.txt`: the answers, served in a fixed shuffled order from a random starting point for each player.
- `data/extra_guesses.txt`: extra words accepted as guesses.

After editing either file, rebuild `words.js`. The build also reads the macOS system dictionary at `/usr/share/dict/words` for accepted guesses.

```bash
python3 scripts/build_words.py
```
