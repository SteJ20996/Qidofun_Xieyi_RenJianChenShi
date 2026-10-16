#!/usr/bin/env python3
"""把遊戲打包成單一 HTML（樣式與腳本全部內嵌）。

    python3 scripts/build-single.py
      → dist/renjian.html            完整頁面，下載後雙擊就能玩（離線也行；楷體字型連得上網才載入，連不上就用系統字型）
      → dist/renjian-artifact.html   沒有 doctype/html/body 外殼的版本，發佈成 claude.ai Artifact 用（發佈時會自動包一層）
"""
import re, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'style.css').read_text(encoding='utf-8')
head = html[html.index('<head>') + 6: html.index('</head>')]
body = html[html.index('<body>') + 6: html.index('</body>')]

font_links = '\n'.join(l.strip() for l in head.splitlines() if 'fonts.g' in l)
body = re.sub(r'<script src="([^"]+)"></script>',
              lambda m: '<script>\n' + (root / m.group(1)).read_text(encoding='utf-8') + '\n</script>', body)
fragment = ('<title>人間塵世</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n' + font_links +
            '\n<style>\n' + css + '\n</style>\n' + body.strip() + '\n')
page = ('<!DOCTYPE html>\n<html lang="zh-Hant-TW">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        '<title>人間塵世</title>\n' + font_links + '\n<style>\n' + css + '\n</style>\n</head>\n<body>\n' +
        body.strip() + '\n</body>\n</html>\n')

out = root / 'dist'; out.mkdir(exist_ok=True)
(out / 'renjian.html').write_text(page, encoding='utf-8')
(out / 'renjian-artifact.html').write_text(fragment, encoding='utf-8')
print('dist/renjian.html', len(page.encode('utf-8')), 'bytes')
print('dist/renjian-artifact.html', len(fragment.encode('utf-8')), 'bytes')
