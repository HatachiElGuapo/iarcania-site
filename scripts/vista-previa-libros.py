#!/usr/bin/env python3
"""Imagen de cada libro para la vista previa de sus enlaces (WhatsApp, Facebook).
Correr después de agregar un libro o cambiar su portada. JPEG, porque WhatsApp no siempre abre WebP.
"""
import json
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
photos = root / "public/libreria"
for b in json.loads((root / "lib/libreria/books.json").read_text()):
    if b.get("noCover"):
        continue
    cover = Image.open(photos / f"{b['id']}.webp").convert("RGB")
    cover.thumbnail((1100, 570), Image.LANCZOS)
    card = Image.new("RGB", (1200, 630), "#2f3438")
    card.paste(cover, ((1200 - cover.width) // 2, (630 - cover.height) // 2))
    card.save(photos / f"{b['id']}-enlace.jpg", quality=80, optimize=True)
