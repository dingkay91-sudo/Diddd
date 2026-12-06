"""Build the landing page.

python3 build.py  ->  ad-setup-30k.html (preview) + ELEMENTOR-PASTE-THIS.html (paste into one Elementor HTML widget)
"""
import base64, pathlib
here = pathlib.Path(__file__).parent
body = (here / "src/page.template.html").read_text(encoding="utf-8")
for i, name in enumerate(["sales-12m.jpg", "client-570k.jpg", "affiliate.jpg", "didi.jpg"]):
    b64 = base64.b64encode((here / "src/images" / name).read_bytes()).decode()
    body = body.replace(f"__IMG{i}__", "data:image/jpeg;base64," + b64)
fonts = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n'
         '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
         '<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@600;700;800&display=swap" rel="stylesheet">\n')
(here / "ELEMENTOR-PASTE-THIS.html").write_text(
    fonts + '<style>.dlp{margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);width:100vw;max-width:100vw}</style>\n' + body,
    encoding="utf-8")
(here / "ad-setup-30k.html").write_text(
    '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
    '<title>Ad Setup with Didi</title>\n' + fonts + '</head>\n<body style="margin:0">\n' + body + '\n</body>\n</html>\n',
    encoding="utf-8")

# ---- TikTok version: no earnings claims, no timer, booking form ----
main = (here / "src/page.template.html").read_text(encoding="utf-8")
style = main[main.index("<style>"):main.index("</style>") + len("</style>")]
tk = (here / "src/page-tiktok.template.html").read_text(encoding="utf-8").replace("__STYLE__", style)
tk = tk.replace("__IMG3__", "data:image/jpeg;base64," + base64.b64encode((here / "src/images/didi.jpg").read_bytes()).decode())
(here / "ELEMENTOR-TIKTOK-PASTE-THIS.html").write_text(
    fonts + '<style>.dlp{margin-left:calc(50% - 50vw);margin-right:calc(50% - 50vw);width:100vw;max-width:100vw}</style>\n' + tk,
    encoding="utf-8")
(here / "ad-setup-tiktok.html").write_text(
    '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
    '<title>Ad Setup with Didi</title>\n' + fonts + '</head>\n<body style="margin:0">\n' + tk + '\n</body>\n</html>\n',
    encoding="utf-8")
print("built")
