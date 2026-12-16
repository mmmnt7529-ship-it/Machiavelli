"""More built-in answers for Mika (Telegram + TikTok live). Each part file has RAW = [(keys, title, text)]."""
import importlib
import pkgutil


def load() -> list[tuple[str, str, str, bool]]:
    out = []
    for m in sorted(pkgutil.iter_modules(__path__), key=lambda m: m.name):
        mod = importlib.import_module(f"{__name__}.{m.name}")
        for row in mod.RAW:
            keys, title, text = row[:3]
            out.append((keys, title, text, row[3] if len(row) > 3 else False))
    return out
