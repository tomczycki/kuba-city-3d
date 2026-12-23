#!/usr/bin/env python3
"""Pobiera model Supertonic 3 (format sherpa-onnx) z rejestru npm i składa jego pliki.

Model: Supertone/supertonic-3, licencja OpenRAIL-M. Paczki @3sln/donki-lle-voice-multi{,-2,-3}
zawierają pliki modelu pocięte na kawałki base64 w modułach JS. Nic z paczek nie jest uruchamiane –
czytamy z nich tylko dane.

Użycie:  python3 -I tools/tts/fetch_model.py KATALOG_MODELU
"""
import base64
import io
import json
import re
import sys
import tarfile
import urllib.request
from pathlib import Path

VERSION = '0.1.1'
PACKAGES = ['donki-lle-voice-multi', 'donki-lle-voice-multi-2', 'donki-lle-voice-multi-3']


def download(name: str) -> dict[str, bytes]:
    url = f'https://registry.npmjs.org/@3sln/{name}/-/{name}-{VERSION}.tgz'
    print('pobieram', url, flush=True)
    data = urllib.request.urlopen(url, timeout=600).read()
    files = {}
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as tar:
        for m in tar.getmembers():
            if m.isfile() and re.fullmatch(r'package/(voice\.js|c/\d+\.js|LICENSE[\w.-]*)', m.name):
                files[m.name] = tar.extractfile(m).read()
    return files


def main() -> None:
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    packs = {f'@3sln/{n}': download(n) for n in PACKAGES}
    voice_js = packs['@3sln/donki-lle-voice-multi']['package/voice.js'].decode()
    meta = json.loads(voice_js[voice_js.index('export default') + len('export default'):].strip().rstrip(';'))
    for name, info in meta['files'].items():
        blob = b''
        for part in info['parts']:
            pkg, rest = part.rsplit('@', 1)
            js = packs[pkg]['package/' + rest.split('/', 1)[1]].decode('ascii')
            m = re.match(r'^export default "([A-Za-z0-9+/=]*)";?\s*$', js)
            if not m:
                raise SystemExit(f'nieoczekiwany format kawałka {part}')
            blob += base64.b64decode(m.group(1))
        if len(blob) != info['size'] or not re.fullmatch(r'[\w.-]+', name):
            raise SystemExit(f'{name}: zła nazwa lub rozmiar {len(blob)} != {info["size"]}')
        (out / name).write_bytes(blob)
        print(' ', name, len(blob))
    for key, data in packs['@3sln/donki-lle-voice-multi'].items():
        if 'LICENSE' in key:
            (out / Path(key).name).write_bytes(data)
    print('gotowe:', out)


if __name__ == '__main__':
    main()
