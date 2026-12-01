"""Baut die Offline-Web-App für GitHub Pages in den Ordner docs/.

index.html ist im Artifact-Format geschrieben (ohne <html>/<head>-Gerüst). Dieses Skript legt das Gerüst
mit Manifest, iPhone-Angaben und Symbolen drum herum, kopiert die übrigen Dateien und setzt im
Service Worker eine neue Cache-Version, damit das Handy Updates lädt.
Start:  py bauen.py
"""
import hashlib
import os
import shutil

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "docs")
COPY = ["app.js", "daten.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"]

HEAD = (
    '<!doctype html><html lang="de"><head><meta charset="utf-8">'
    '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">'
    '<meta name="theme-color" content="#0a0a0b">'
    '<meta name="apple-mobile-web-app-capable" content="yes">'
    '<meta name="mobile-web-app-capable" content="yes">'
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">'
    '<meta name="apple-mobile-web-app-title" content="TrainigsGumpel">'
    '<link rel="manifest" href="manifest.webmanifest">'
    '<link rel="apple-touch-icon" href="apple-touch-icon.png">'
    '<link rel="icon" href="icon-192.png" type="image/png">'
    "<style>:root{color-scheme:dark;padding-top:env(safe-area-inset-top,0px);"
    "padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui,sans-serif}"
    "img{max-width:100%}[hidden]{display:none!important}</style>"
)


def read(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return f.read()


def main():
    os.makedirs(OUT, exist_ok=True)
    page = read("index.html")
    cut = page.index("</style>") + len("</style>")
    html = HEAD + page[:cut] + "</head><body>" + page[cut:] + "</body></html>"
    with open(os.path.join(OUT, "index.html"), "w", encoding="utf-8", newline="\n") as f:
        f.write(html)

    digest = hashlib.sha1(html.encode("utf-8"))
    for name in COPY:
        src = os.path.join(ROOT, name)
        if not os.path.exists(src):
            raise SystemExit(f"Fehlt: {name}")
        shutil.copyfile(src, os.path.join(OUT, name))
        with open(src, "rb") as f:
            digest.update(f.read())

    sw = read("sw.js").replace("__VERSION__", digest.hexdigest()[:10])
    with open(os.path.join(OUT, "sw.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write(sw)
    open(os.path.join(OUT, ".nojekyll"), "w").close()
    print(f"Fertig: {OUT} (Cache-Version {digest.hexdigest()[:10]})")


if __name__ == "__main__":
    main()
