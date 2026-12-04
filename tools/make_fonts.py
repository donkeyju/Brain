"""
글꼴 줄이기 도구 (설치형 웹앱용)

앱에서 실제로 쓰는 글자만 남겨서 글꼴 파일을 작게 만들어요.
놀이 문장·단어·속담을 고치거나 새 놀이를 넣으면 이 도구를 다시 돌려 주세요.
(목록에 없는 글자는 휴대폰 기본 글꼴로 보여서 깨지지는 않아요)

준비: pip install fonttools brotli
원본 글꼴: https://github.com/google/fonts 의 ofl/jua/Jua-Regular.ttf, ofl/notosanskr/NotoSansKR[wght].ttf
실행: python3 tools/make_fonts.py <원본 글꼴 폴더>
결과: fonts/ 폴더의 woff2 파일 4개
"""
import sys, glob, os
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else '.'
OUT = os.path.join(ROOT, 'fonts')
os.makedirs(OUT, exist_ok=True)

# 1) 앱 파일에 들어 있는 모든 글자 + 영문·숫자·기호
chars = set()
for path in glob.glob(os.path.join(ROOT, '*.html')) + glob.glob(os.path.join(ROOT, 'js', '**', '*.js'), recursive=True):
    chars |= set(open(path, encoding='utf-8').read())
chars |= {chr(c) for c in range(0x20, 0x7F)}
chars |= set('·…→←↓↑✓✕○●△□“”‘’「」『』~％')
text = ''.join(sorted(c for c in chars if c.isprintable()))
print('글자 수:', len(text), '(한글', sum(1 for c in text if '가' <= c <= '힣'), '자)')

def make(src_font, out_name):
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    sub = subset.Subsetter(opts)
    sub.populate(text=text)
    sub.subset(src_font)
    out = os.path.join(OUT, out_name)
    src_font.flavor = 'woff2'
    src_font.save(out)
    print(out_name, round(os.path.getsize(out) / 1024), 'KB')

# 2) 주아(제목용)
make(TTFont(os.path.join(SRC, 'Jua-Regular.ttf')), 'jua.woff2')
# 3) 본고딕(본문용): 굵기가 바뀌는 글꼴에서 500·700·900 굵기만 따로 뽑아요
for w in (500, 700, 900):
    vf = TTFont(os.path.join(SRC, 'NotoSansKR[wght].ttf'))
    make(instancer.instantiateVariableFont(vf, {'wght': w}), f'noto-kr-{w}.woff2')
