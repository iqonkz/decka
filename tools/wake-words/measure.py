"""T45.1: how would other wake words do in the recognizer of "Decka"? Measures only; the product is not changed.

Needs Python 3.12 with numpy, sentencepiece, soundfile and miniaudio, and the release builds of the examples
`wake_eval` and `piper_say`. Everything it downloads or writes lives in <work> (not in git). See README.md.

    measure.py <work> prep                  the speech and music without the word: 16 kHz WAV files in parts
    measure.py <work> keywords              the keyword files of every word and level
    measure.py <work> say <piper folder>    every phrase by every Piper voice, clean and with noise
    measure.py <work> run [workers] [sec]   wake_eval over everything not measured yet; after `sec` no new run starts
    measure.py <work> table                 the table
"""
import io
import json
import os
import re
import subprocess
import sys
import tarfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import soundfile

RATE = 16_000
REPO = Path(__file__).resolve().parents[2]
PART_SECONDS = 20 * 60

# The word, as it is written for the voices (Latin, Cyrillic) and the ways it may sound to a Russian model: the
# stressed vowel as it is, reduced or hard - the same rule that gave "Decka" its three main spellings.
WORDS = {
    "decka": ("Decka", "Декка", ["декка", "дэка", "дэкка"]),
    "kevixa": ("Kevixa", "Кевикса", ["кевикса", "кивикса", "кэвикса"]),
    "zevona": ("Zevona", "Зевона", ["зевона", "зивона", "зэвона"]),
    "karixa": ("Karixa", "Карикса", ["карикса", "корикса", "кэрикса"]),
    "tekiva": ("Tekiva", "Текива", ["текива", "тикива", "тэкива"]),
}
# The same (bonus, threshold) for every spelling of every word: from careful to keen.
LEVELS = {"careful": (2.0, 0.20), "medium": (2.0, 0.12), "keen": (3.0, 0.08)}
# What the product ships at "medium" (`Sensitivity::Medium` and the stop words of `voice/wake.rs`).
PRODUCT = [("▁де к ка", 3.0, 0.08), ("▁д э ка", 2.0, 0.12), ("▁д э к ка", 3.0, 0.08), ("▁де ка", 2.0, 0.35)]
STOPS = [("▁сто п", "stop0"), ("▁с то п", "stop1"), ("▁с т о п", "stop2"), ("▁с та п", "stop3"), ("▁х ва ти т", "enough0"), ("▁х ва т и т", "enough1")]

PHRASES = {
    "ru": ["{w}, который час?", "{w}, включи музыку."],
    "kk": ["{w}, сағат неше?", "{w}, музыка қос."],
    "en": ["{w}, what time is it?", "{w}, play some music."],
    "de": ["{w}, wie spät ist es?", "{w}, spiel Musik."],
    "es": ["{w}, ¿qué hora es?", "{w}, pon música."],
    "fr": ["{w}, quelle heure est-il ?", "{w}, mets de la musique."],
    "pt": ["{w}, que horas são?", "{w}, toca música."],
}
SPEEDS = [0.9, 1.05, 1.25]
NOISE = {"clean": None, "snr20": 20, "snr10": 10, "snr0": 0}


def write(path, samples):
    path.parent.mkdir(parents=True, exist_ok=True)
    soundfile.write(path, np.clip(samples, -1.0, 1.0), RATE, subtype="PCM_16")


def resample(x, rate):
    if rate == RATE:
        return x
    # A low pass first, so that nothing folds back into the speech.
    if rate > RATE:
        cut = RATE / rate * 0.95
        t = np.arange(-48, 49)
        taps = cut * np.sinc(cut * t) * np.hamming(len(t))
        x = np.convolve(x, taps / taps.sum(), mode="same")
    at = np.arange(int(len(x) * RATE / rate)) * rate / RATE
    return np.interp(at, np.arange(len(x)), x)


class Parts:
    """Puts files into folders of about PART_SECONDS of sound each."""

    def __init__(self, base, name):
        self.base, self.name, self.part, self.seconds, self.total = base, name, 1, 0.0, 0.0

    def add(self, file, samples):
        if self.seconds >= PART_SECONDS:
            self.part, self.seconds = self.part + 1, 0.0
        write(self.base / f"{self.name}-{self.part:02d}" / file, samples)
        self.seconds += len(samples) / RATE
        self.total += len(samples) / RATE


def prep(work):
    negatives = work / "neg"
    for lang in ("ru", "en", "kk"):
        parts = Parts(negatives, lang)
        source = work / f"dl-{lang}"
        with tarfile.open(source / "test.tar.gz", "r:gz") as tar:
            n = 0
            for member in tar:
                if not (member.isfile() and member.name.lower().endswith(".wav")):
                    continue
                # Only the bytes are used: the name inside the archive never becomes a path.
                samples, rate = soundfile.read(io.BytesIO(tar.extractfile(member).read()), dtype="float64", always_2d=True)
                n += 1
                parts.add(f"{n:05d}.wav", resample(samples.mean(axis=1), rate))
        print(f"{lang}: {n} files, {parts.total / 60:.1f} min")
    import miniaudio

    parts = Parts(negatives, "music")
    for track in sorted((work / "dl-music").glob("*.mp3")):
        decoded = miniaudio.decode_file(str(track), output_format=miniaudio.SampleFormat.SIGNED16, nchannels=1, sample_rate=RATE)
        parts.add(f"{track.stem}.wav", np.array(decoded.samples, dtype="float64") / 32768.0)
    print(f"music: {parts.total / 60:.1f} min")


def keywords(work):
    import sentencepiece

    model = sentencepiece.SentencePieceProcessor(model_file=str(work / "dl-bpe" / "bpe.model"))
    folder = work / "keywords"
    folder.mkdir(parents=True, exist_ok=True)
    stops = "".join(f"{pieces} :2.00 #0.15 @{name}\n" for pieces, name in STOPS)

    def save(name, lines):
        text = "".join(f"{pieces} :{score:.2f} #{threshold:.2f} @decka{i}\n" for i, (pieces, score, threshold) in enumerate(lines))
        (folder / f"{name}.txt").write_text(text + stops, encoding="utf-8", newline="\n")

    save("decka-product", PRODUCT)
    for word, (_, _, spellings) in WORDS.items():
        pieces = [" ".join(model.encode(s, out_type=str)) for s in spellings]
        print(word, pieces)
        for level, (score, threshold) in LEVELS.items():
            save(f"{word}-{level}", [(p, score, threshold) for p in pieces])


def say(work, piper):
    piper = Path(piper)
    exe = REPO / "target" / "release" / "examples" / "piper_say.exe"
    voices = sorted(p.name for p in (piper / "ai" / "tts" / "voices").iterdir())
    random = np.random.default_rng(45)
    jobs = []
    for word, (latin, cyrillic, _) in WORDS.items():
        for voice in voices:
            lang = voice[:2]
            written = cyrillic if lang in ("ru", "kk") else latin
            for p, phrase in enumerate(PHRASES[lang]):
                for s, speed in enumerate(SPEEDS):
                    jobs.append((word, voice, f"{voice}-{p}-{s}", phrase.format(w=written), speed))

    def one(job):
        word, voice, name, text, speed = job
        raw = work / "tts" / word / f"{name}.wav"
        if not raw.exists():
            raw.parent.mkdir(parents=True, exist_ok=True)
            done = subprocess.run([str(exe), str(piper), "wav", voice, str(raw), text, str(speed)], capture_output=True)
            if done.returncode != 0:
                raise RuntimeError(f"{voice}: {done.stderr.decode(errors='replace')[-400:]}")

    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(one, jobs))
    for word, voice, name, _, _ in jobs:
        samples, rate = soundfile.read(work / "tts" / word / f"{name}.wav", dtype="float64", always_2d=True)
        x = resample(samples.mean(axis=1), rate)
        loud = x[np.abs(x) > 0.02]
        level = np.sqrt(np.mean(loud**2)) if len(loud) else np.sqrt(np.mean(x**2))
        x = x * (0.05 / max(level, 1e-6))
        x = np.concatenate([np.zeros(RATE // 2), x, np.zeros(RATE // 2)])
        for noise, snr in NOISE.items():
            y = x
            if snr is not None:
                # Pink noise (more of it low, as in a room), `snr` dB under the speech.
                spectrum = np.fft.rfft(random.standard_normal(len(x)))
                spectrum /= np.sqrt(np.maximum(np.arange(len(spectrum)), 1.0))
                pink = np.fft.irfft(spectrum, n=len(x))
                pink *= 0.05 / (10 ** (snr / 20)) / np.sqrt(np.mean(pink**2))
                y = x + pink
            write(work / "pos" / word / noise / f"{name}.wav", y)
    print(f"{len(jobs)} phrases by {len(voices)} voices, {len(NOISE)} noise levels")


def run(work, workers, seconds):
    until = time.monotonic() + seconds
    exe = REPO / "target" / "release" / "examples" / "wake_eval.exe"
    wake = work / "wake"
    library = next(wake.glob("runtime-*/**/sherpa-onnx-c-api.dll"))
    model = next(wake.glob("model-*"))
    empty = work / "empty"
    empty.mkdir(exist_ok=True)
    results = work / "results"
    results.mkdir(exist_ok=True)
    jobs = []
    for file in sorted((work / "keywords").glob("*.txt")):
        word = file.stem.rsplit("-", 1)[0]
        for part in sorted((work / "neg").iterdir()):
            jobs.append((file, f"{file.stem}__neg__{part.name}", empty, part))
        for noise in NOISE:
            jobs.append((file, f"{file.stem}__pos__{noise}", work / "pos" / word / noise, empty))

    def one(job):
        file, name, positives, negatives = job
        out = results / f"{name}.txt"
        if out.exists() or time.monotonic() > until:
            return
        env ={**os.environ, "DECKA_WAKE_KEYWORDS": str(file)}
        done = subprocess.run([str(exe), str(library), str(model), "medium", str(positives), str(negatives)], capture_output=True, env=env)
        if done.returncode != 0:
            raise RuntimeError(f"{name}: {done.stderr.decode(errors='replace')[-400:]}")
        out.write_bytes(done.stdout)

    todo = [j for j in jobs if not (results / f"{j[1]}.txt").exists()]
    print(f"{len(todo)} of {len(jobs)} runs to do", flush=True)
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for i, _ in enumerate(pool.map(one, todo), 1):
            if i % 20 == 0:
                print(f"{i}/{len(todo)}", flush=True)
    left = sum(not (results / f"{j[1]}.txt").exists() for j in jobs)
    print(f"{left} runs left" if left else "done")


def by_voices(work, summary):
    """Caught, by the language of the voices: quiet (clean, 20 dB) / noisy (10 dB, 0 dB)."""
    groups = {"Russian": ("ru",), "Kazakh": ("kk",), "other": ("de", "en", "es", "fr", "pt")}
    loudness = {"quiet": ("clean", "snr20"), "noisy": ("snr10", "snr0")}
    print("\n| word and level | " + " | ".join(f"{g}: quiet / noisy" for g in groups) + " | all: quiet / noisy |")
    print("|---|" + "---|" * (len(groups) + 1))
    for config in summary:
        word = config.rsplit("-", 1)[0]
        files = sorted(p.name for p in (work / "pos" / word / "clean").glob("*.wav"))
        cells = []
        for langs in [*groups.values(), None]:
            pair = []
            for noises in loudness.values():
                total = caught = 0
                for noise in noises:
                    text = (work / "results" / f"{config}__pos__{noise}.txt").read_text(encoding="utf-8", errors="replace")
                    missed = {Path(line[len("missed: "):].strip()).name for line in text.splitlines() if line.startswith("missed: ")}
                    mine = [f for f in files if langs is None or f[:2] in langs]
                    total += len(mine)
                    caught += sum(f not in missed for f in mine)
                pair.append(f"{100 * caught / total:.0f} %" if total else "-")
            cells.append(" / ".join(pair))
        print(f"| {config} | " + " | ".join(cells) + " |")


def table(work):
    rows = {}
    for out in sorted((work / "results").glob("*.txt")):
        config, kind, rest = out.stem.split("__")
        text = out.read_text(encoding="utf-8", errors="replace")
        row = rows.setdefault(config, {"neg": {}, "pos": {}})
        if kind == "neg":
            minutes, hits = re.search(r"negatives: ([\d.]+) min, false alarms: decka (\d+)", text).groups()
            kept = row["neg"].setdefault(rest.rsplit("-", 1)[0], [0.0, 0])
            kept[0] += float(minutes)
            kept[1] += int(hits)
        else:
            # The first line of this kind is the positives; the empty folder prints its own lines after it.
            files, missed = re.search(r"Decka: (\d+) files, missed (\d+)", text).groups()
            row["pos"][rest] = (int(files) - int(missed), int(files))
    sets = ["ru", "en", "kk", "music"]
    print("| word and level | " + " | ".join(f"false/h {s}" for s in sets) + " | false/h speech | " + " | ".join(NOISE) + " |")
    print("|---|" + "---|" * (len(sets) + 1 + len(NOISE)))
    summary = {}
    for config, row in rows.items():
        per = [row["neg"].get(s) for s in sets]
        rate = lambda v: f"{v[1] * 60 / v[0]:.2f}" if v and v[0] else "-"
        speech = [sum(row["neg"][s][i] for s in sets[:3] if s in row["neg"]) for i in (0, 1)]
        caught = [row["pos"].get(n) for n in NOISE]
        print(f"| {config} | " + " | ".join(rate(v) for v in per) + f" | {rate(speech)} | " + " | ".join(f"{100 * c[0] / c[1]:.0f} %" if c else "-" for c in caught) + " |")
        summary[config] = row
    hours = {s: round(next(iter(rows.values()))["neg"].get(s, [0])[0] / 60, 2) for s in sets}
    print(f"\nhours without the word: {hours}")
    by_voices(work, summary)
    (work / "summary.json").write_text(json.dumps(summary, indent=1), encoding="utf-8")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    work = Path(sys.argv[1]).resolve()
    command, rest = sys.argv[2], sys.argv[3:]
    if command == "prep":
        prep(work)
    elif command == "keywords":
        keywords(work)
    elif command == "say":
        say(work, rest[0])
    elif command == "run":
        run(work, int(rest[0]) if rest else 6, float(rest[1]) if len(rest) > 1 else float("inf"))
    elif command == "table":
        table(work)
    else:
        sys.exit(__doc__)
