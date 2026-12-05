"""Persistent local Piper process. Its stdout carries NDJSON responses only."""

import base64
import io
import json
import sys
import wave
from pathlib import Path

from piper_tts import PiperVoice, SynthesisConfig


ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / ".runtime" / "voices" / "ro_RO-mihai-medium.onnx"
voice = PiperVoice.load(MODEL, include_alignments=True)


def synthesize(text, speed):
    config = SynthesisConfig(
        length_scale=voice.config.length_scale / speed,
        noise_scale=voice.config.noise_scale,
        noise_w_scale=voice.config.noise_w_scale,
        volume=0.90,
    )
    chunks = []
    events = []
    sample_cursor = 0
    word_id = 0
    in_word = False
    stress_start = None
    stress = ""
    rate = voice.config.sample_rate

    def event(kind, sample, identifier=""):
        events.append({
            "type": kind, "audio_position": sample * 1000 / rate, "id": identifier
        })

    for chunk in voice.synthesize(text, config, include_alignments=True):
        alignments = chunk.phoneme_alignments
        if not alignments:
            raise RuntimeError("Modelul Piper nu furnizează timpi de foneme.")
        expected = len(chunk.audio_int16_array)
        total = sum(int(item.num_samples) for item in alignments)
        if total <= 0 or abs(total - expected) > 1024:
            raise RuntimeError("Timpii Piper nu corespund duratei audio.")
        scale = expected / total
        local_cursor = 0
        for alignment in alignments:
            start = sample_cursor + round(local_cursor * scale)
            local_cursor += int(alignment.num_samples)
            phone = alignment.phoneme
            if phone in ("ˈ", "ˌ"):
                stress_start = start
                stress = phone
                continue
            if phone in ("^", "$", "_", " ", ",", ".", "!", "?", ";", ":"):
                event("phoneme", stress_start if stress_start is not None else start)
                in_word = False
                stress_start = None
                stress = ""
                continue
            if not phone:
                continue
            beginning = stress_start if stress_start is not None else start
            if not in_word:
                word_id += 1
                event("word", beginning, word_id)
                in_word = True
            event("phoneme", beginning, stress + phone)
            stress_start = None
            stress = ""
        chunks.append(chunk.audio_int16_bytes)
        sample_cursor += expected
        event("phoneme", sample_cursor)
        in_word = False

    event("end", sample_cursor)
    with io.BytesIO() as output:
        with wave.open(output, "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(rate)
            wav.writeframes(b"".join(chunks))
        audio = base64.b64encode(output.getvalue()).decode("ascii")
    return {"audio": audio, "duration": sample_cursor / rate, "events": events}


for line in sys.stdin:
    job = {}
    try:
        job = json.loads(line)
        text = job["text"]
        speed = float(job["speed"])
        if not isinstance(text, str) or not text.strip() or not 0.75 <= speed <= 1.5:
            raise ValueError("Text sau viteză Piper invalidă.")
        result = {"id": job["id"], "speech": synthesize(text, speed)}
    except Exception as error:
        print(f"Piper: {error}", file=sys.stderr, flush=True)
        result = {"id": job.get("id"), "error": "Sinteza Piper a eșuat. Verifică modelul și instalarea."}
    print(json.dumps(result, ensure_ascii=False), flush=True)
