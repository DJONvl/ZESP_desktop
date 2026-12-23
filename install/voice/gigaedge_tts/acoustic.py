"""GigaEdge TTS acoustic engine on ONNX Runtime (Python port of the SDK VITS acoustic model)."""
from __future__ import annotations

import json
import math
import re
from pathlib import Path

import numpy as np
import onnxruntime as ort

PUNCT = set("!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~")
BERT_WINDOW = 511


def is_letter(ch: str) -> bool:
    return ("а" <= ch <= "я") or ("А" <= ch <= "Я") or ch in "ёЁ"


def is_cyr_vowel(ch: str) -> bool:
    return ch.lower() in "аеёиоуыэюя"


class WordPiece:
    def __init__(self, vocab_text: str, max_word_length: int = 100):
        self.ids: dict[str, int] = {}
        n = 0
        for line in vocab_text.split("\n"):
            tok = line.rstrip("\r")
            if tok:
                self.ids[tok] = n
                n += 1
        self.unk = self.ids["[UNK]"]
        self.max_word_length = max_word_length

    def _add_word(self, text: str, begin: int, end: int, out: list):
        bounds = []
        pos = begin
        while pos < end and len(bounds) <= self.max_word_length:
            bounds.append(pos)
            pos += 1
        bounds.append(end)
        first = len(out)
        start = 0
        while start + 1 < len(bounds) and len(bounds) <= self.max_word_length + 1:
            stop = len(bounds) - 1
            found = False
            while stop > start:
                piece = ("" if start == 0 else "##") + text[bounds[start]:bounds[stop]]
                if piece in self.ids:
                    out.append((self.ids[piece], bounds[start], bounds[stop] - bounds[start], False))
                    found = True
                    break
                stop -= 1
            if not found:
                del out[first:]
                break
            start = stop
        if len(out) == first:
            out.append((self.unk, begin, end - begin, True))

    def tokenize(self, text: str):
        out = []
        n = len(text)
        word = None
        pos = 0
        while pos < n:
            ch = text[pos]
            space = ch == " " or ("\t" <= ch <= "\r")
            punct = ch in PUNCT
            if (space or punct) and word is not None:
                self._add_word(text, word, pos, out)
                word = None
            if punct:
                self._add_word(text, pos, pos + 1, out)
            elif not space and word is None:
                word = pos
            pos += 1
        if word is not None:
            self._add_word(text, word, n, out)
        return out


class Acoustic:
    def __init__(self, model_dir: str | Path, threads: int = 4, speed: float = 1.0,
                 noise_scale: float | None = None, noise_scale_w: float | None = None, gain_db: float = 0.0):
        self.dir = Path(model_dir)
        self.voice = json.loads((self.dir / "models" / "voice.json").read_text(encoding="utf-8"))
        self.alphabet = self.voice["supported_characters"]
        self.speed = float(speed)
        self.noise_scale = float(noise_scale if noise_scale is not None else self.voice["noise_scale"])
        self.noise_scale_w = float(noise_scale_w if noise_scale_w is not None else self.voice["noise_scale_w"])
        self.gain = float(10.0 ** ((self.voice["gain_db"] - 20.0 + gain_db) / 20.0))
        self.letter_scale = float(self.voice["length_scale"]) / self.speed
        self.other_scale = 1.0 / self.speed
        st = self.voice["cpu_vits_configuration"]
        self.num_frames = int(st["num_frames"])
        self.flow_overlap = int(st["flow_overlap"])
        self.decoder_overlap = int(st["decoder_overlap"])
        self.decoder_step = self.num_frames - self.decoder_overlap
        self.sample_rate = int(self.voice["model_sample_rate"])
        self.embedding_dims = list(self.voice["embedding_dims"])
        self.forced_labels = {i: int(self.voice["force_feature_label_dict"][name])
                              for i, name in enumerate(self.voice["feature_names"])
                              if name in self.voice.get("force_feature_label_dict", {})}
        self.wp = WordPiece((self.dir / "models" / "bert_vocab.txt").read_text(encoding="utf-8"))

        so = ort.SessionOptions()
        so.intra_op_num_threads = int(threads)
        so.inter_op_num_threads = 1
        prov = ["CPUExecutionProvider"]

        def load(rel: str):
            return ort.InferenceSession(str(self.dir / rel), sess_options=so, providers=prov)

        self.bert_s = load("models/bert.onnx")
        self.tqf0_s = load("models/text_qf0.onnx")
        self.full_s = load("models/full_text.onnx")
        self.lr_s = load("models/length_regulator.onnx")
        self.flow_s = load("models/flow.onnx")
        self.dec_s = load("models/decoder.onnx")
        self.pause_s = None
        if (self.dir / "models" / "pause_predictor.onnx").is_file():
            self.pause_s = load("models/pause_predictor.onnx")

    # ---- text encoding ----
    def encode_text(self, marked: str) -> np.ndarray:
        ids = []
        for ch in marked:
            idx = self.alphabet.find(ch)
            if idx < 0:
                raise ValueError(f"symbol {ch!r} is not in the voice alphabet")
            if self.voice.get("blank_intersperse", True):
                ids.append(0)
            ids.append(idx)
        if self.voice.get("blank_intersperse", True):
            ids.append(0)
        return np.asarray(ids, dtype=np.int64)

    def bert_embed(self, plain: str):
        tokens = self.wp.tokenize(plain)
        values = []
        size = 0
        for begin in range(0, len(tokens), BERT_WINDOW):
            chunk = tokens[begin:begin + BERT_WINDOW]
            ids = np.asarray([[t[0] for t in chunk]], dtype=np.int64)
            mask = np.ones_like(ids)
            enc = self.bert_s.run(None, {"token_ids": ids, "attention_mask": mask})[0]
            size = enc.shape[2]
            values.append(enc[0])
        if not values:
            raise ValueError("no BERT tokens")
        return tokens, np.concatenate(values, axis=0), size  # [T, 768]

    @staticmethod
    def _words(text: str, letter_ok):
        return [(m.start(), m.end() - m.start()) for m in re.finditer(r"[A-Za-zА-Яа-яЁё]+", text)]

    def prosody_labels(self, plain: str, marked: str, tokens, bert_vals, logits: np.ndarray):
        dims = self.embedding_dims
        features = len(dims)
        classes = logits.shape[2]
        # token per plain char
        token_at = [-1] * len(plain)
        for ti, (tid, begin, size, unknown) in enumerate(tokens):
            if not unknown and size > 0 and is_letter(plain[begin]):
                for p in range(begin, begin + size):
                    token_at[p] = ti
        # words in plain / marked
        plain_words = self._words(plain, None)
        marked_words = [(m.start(), m.end() - m.start()) for m in re.finditer(r"[A-Za-zА-Яа-яЁё]+", marked)]
        # rows default = dims (padding class)
        rows = [list(dims) for _ in range(len(marked))]
        pword = 0
        for mw_begin, mw_size in marked_words:
            if pword >= len(plain_words):
                break
            pw_begin, pw_size = plain_words[pword]
            pword += 1
            from_letters = [i for i in range(pw_begin, pw_begin + pw_size) if is_letter(plain[i])]
            to_letters = [i for i in range(mw_begin, mw_begin + mw_size) if is_letter(marked[i])]
            if not from_letters or not to_letters:
                continue
            for k, mpos in enumerate(to_letters):
                src = from_letters[k * len(from_letters) // len(to_letters)]
                ti = token_at[src]
                if ti < 0:
                    continue
                lg = logits[0, ti]  # [classes, features]
                row = rows[mpos]
                for f in range(features):
                    best = 0
                    for lab in range(1, dims[f]):
                        if lg[lab, f] > lg[best, f]:
                            best = lab
                    row[f] = best
                for f, lab in self.forced_labels.items():
                    row[f] = lab
        return np.asarray([rows], dtype=np.int64)

    def add_pauses(self, plain: str, marked: str, bert_vals, tokens) -> tuple[str, int]:
        """pause_predictor: '^' after a word when the pause probability is above pause_threshold."""
        if self.pause_s is None:
            return marked, 0
        plain_words = self._words(plain, None)
        marked_words = [(m.start(), m.end() - m.start()) for m in re.finditer(r"[A-Za-zА-Яа-яЁё]+", marked)]
        if len(plain_words) < 2:
            return marked, 0
        scores = self.pause_s.run(None, {"bert_embeddings": bert_vals[None, :, :].astype(np.float32)})[0][0]
        threshold = float(self.voice.get("pause_threshold", 0.7))
        out = []
        copied = 0
        token = 0
        added = 0
        T = len(tokens)
        self.last_probs = []
        for wi, (pb, ps) in enumerate(plain_words):
            if wi >= len(marked_words):
                break
            mb, ms = marked_words[wi]
            last = None
            while token < T and tokens[token][1] < pb + ps:
                if tokens[token][1] >= pb:
                    last = token
                token += 1
            if last is None:
                continue
            prob = 1.0 / (1.0 + math.exp(float(scores[last][0] - scores[last][1])))
            self.last_probs.append((plain[pb:pb + ps], round(prob, 3), last))
            if prob <= threshold:
                continue
            end = mb + ms
            nxt = end
            while nxt < len(marked) and marked[nxt] == " ":
                nxt += 1
            if nxt >= len(marked) or not is_letter(marked[nxt]):
                continue
            out.append(marked[copied:end])
            out.append("^")
            copied = end
            added += 1
        out.append(marked[copied:])
        return "".join(out), added

    def synth(self, plain: str, marked: str, speaker: int = 0) -> np.ndarray:
        tokens, bert_vals, size = self.bert_embed(plain)
        T = len(tokens)
        marked, paused = self.add_pauses(plain, marked, bert_vals, tokens)
        self.last_paused = paused
        self.last_marked = marked
        # text_qf0
        ids = self.encode_text(marked)
        S = len(ids)
        text_mask = np.ones((1, S), dtype=np.int64)
        bert_emb = bert_vals[None, :, :].astype(np.float32)
        bert_mask = np.ones((1, T), dtype=np.int64)
        spk = np.asarray([speaker], dtype=np.int64)
        text_emb, qf0_logits = self.tqf0_s.run(None, {
            "text_ids": ids[None, :], "text_mask": text_mask, "bert_emb": bert_emb,
            "bert_mask": bert_mask, "speaker_ids": spk,
        })
        # labels per marked symbol (N rows); full_text tensor is sized by ids (S = 2N+1):
        # the SDK copies the N rows to the head and leaves the rest zero.
        labels = self.prosody_labels(plain, marked, tokens, bert_vals, qf0_logits)
        assert labels.shape[1] == len(marked), (labels.shape, len(marked))
        if self.voice.get("blank_intersperse", True):
            # SDK layout for ids [0, id0, 0, id1, ..., 0]:
            #   row 0 = padding (dims), then every symbol row twice: row_i, row_i
            f = labels.shape[2]
            q_labels = np.empty((1, S, f), dtype=np.int64)
            q_labels[0, 0] = self.embedding_dims
            n = labels.shape[1]
            idx = 1
            for i in range(n):
                q_labels[0, idx] = labels[0, i]
                q_labels[0, idx + 1] = labels[0, i]
                idx += 2
        else:
            q_labels = labels
        # length_scale per id: a letter symbol of the alphabet -> letter scale, else other scale
        length_scale = np.asarray([[self.letter_scale if is_letter(self.alphabet[int(i)]) else self.other_scale
                                    for i in ids]], dtype=np.float32)
        m_p, logs_p, w_ceil, y_lengths = self.full_s.run(None, {
            "text_emb": text_emb, "text_mask": text_mask, "q_labels": q_labels,
            "bert_emb": bert_emb, "bert_mask": bert_mask, "speaker_ids": spk,
            "length_scale": length_scale, "noise_scale_w": np.asarray([self.noise_scale_w], dtype=np.float32),
        })
        spec_frames = int(y_lengths[0])
        audio_frames = min(int(round(float(w_ceil.sum()))), spec_frames)
        self.last_spec = spec_frames
        self.last_audio = audio_frames
        self.last_wceil = [round(float(v), 2) for v in w_ceil.reshape(-1)[:24]]
        self.last_labels_flat = [int(v) for v in labels.reshape(-1)[:30]]
        self.last_ids_len = int(len(ids))
        self.last_tokens = int(len(tokens))
        if audio_frames <= 0:
            return np.zeros(0, dtype=np.float32)
        # length regulator
        attn_mask = np.ones((1, 1, spec_frames, S), dtype=np.int64)
        z_p, y_mask = self.lr_s.run(None, {
            "m_p": m_p, "logs_p": logs_p, "w_ceil": w_ceil, "attn_mask": attn_mask,
            "noise_scale": np.asarray([self.noise_scale], dtype=np.float32),
        })
        channels = z_p.shape[1]
        # streaming loop
        state_flow = np.zeros((4, 4, 1, channels, 2), dtype=np.float32)
        state_dec = np.zeros((1, self.voice["cpu_vits_configuration"]["padding_parameter_size"]), dtype=np.float32)
        dec_frames = np.zeros((1, channels, self.num_frames), dtype=np.float32)
        dec_count = 0
        step = 0
        out = []
        left = audio_frames
        while left > 0:
            first = step == 0
            take = self.num_frames if first else self.decoder_step
            begin = 0 if first else self.num_frames + (step - 1) * self.decoder_step
            window = take + self.flow_overlap
            if begin < spec_frames:
                x = np.zeros((1, channels, window), dtype=np.float32)
                valid = min(window, spec_frames - begin)
                x[0, :, :valid] = z_p[0, :, begin:begin + valid]
                x_mask = np.zeros((1, 1, window), dtype=np.int64)
                x_mask[0, 0, :valid] = y_mask[0, 0, begin:begin + valid]
                flow_out, state_flow = self.flow_s.run(None, {
                    "x": x, "x_mask": x_mask, "prev_outputs": state_flow,
                    "num_frames": np.asarray([window], dtype=np.int64),
                    "overlap": np.asarray([self.flow_overlap], dtype=np.int64),
                    "speaker_ids": spk,
                })
                dec_frames[0, :, dec_count:dec_count + take] = flow_out[0, :, :take]
                dec_count += take
            wav, state_dec = self.dec_s.run(None, {
                "x": dec_frames, "prev_outputs": state_dec,
                "num_frames": np.asarray([self.num_frames], dtype=np.int64),
                "overlap": np.asarray([self.decoder_overlap], dtype=np.int64),
                "speaker_ids": spk,
            })
            samples = wav.size
            per_frame = samples // self.num_frames
            self.last_per_frame = per_frame
            ready = min(self.decoder_step, left)
            chunk = wav.reshape(-1)[:ready * per_frame].astype(np.float32) * self.gain
            out.append(np.clip(chunk, -1.0, 1.0))
            left -= ready
            kept = dec_count - self.decoder_step if dec_count > self.decoder_step else 0
            if kept > 0:
                dec_frames[0, :, :kept] = dec_frames[0, :, dec_count - kept:dec_count]
            dec_frames[0, :, kept:] = 0.0
            dec_count = kept
            step += 1
        return np.concatenate(out) if out else np.zeros(0, dtype=np.float32)
