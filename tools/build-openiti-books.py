"""Builds the paged-reader JSON of two classical books from their OpenITI text files.

usage: python -I -X utf8 tools/build-openiti-books.py <folder with manar.txt and maqalat.txt> public/books

Sources (github.com/OpenITI, release data folders):
  manar.txt    0775AH  0751IbnQayyimJawziyya.ManarMunif.Shamela0008566-ara1
  maqalat.txt  0325AH  0324Ashcari.MaqalatIslamiyyin.Shamela0037614-ara1

The text is never reworded. Only file markup is dropped (page and milestone tokens, `</span>`, `#`, `~~`,
bare «فصل N» lines); the run stops if any other word is lost, added or moved.
"""
import json
import pathlib
import re
import sys

SRC, OUT = map(pathlib.Path, sys.argv[1:3])
PAGE = re.compile(r'PageV\d+P(\d+)')
FASL = re.compile(r'فصل\s*-?\s*(?:\n#\s*)?(\d+)\s*-(?=\s)')
MANAR_PLATES = (89, 90)  # two picture pages of the print; the file has no marker for them
END = tuple('.:؟!،؛»"}')

# Each title is the chapter's own wording, in the order of the 50 chapters.
MANAR_TITLES = """سئلت عن حديث «صلاة بسواك أفضل من سبعين صلاة بغير سواك»
المسألة الثانية وهي تفضيل سبحان الله وبحمده عدد خلقه
المسألة الثالثة وهي كون صيام ثلاثة أيام من كل شهر تعدل صيام الشهر
المسألة الرابعة وهي قوله في الحديث: «من دخل السوق فقال لا إله إلا الله»
هل يمكن معرفة الحديث الموضوع بضابط من غير أن ينظر في سنده
أمور كلية يعرف بها كون الحديث موضوعا
تكذيب الحس له
سماجة الحديث وكونه مما يسخر منه
مناقصة الحديث لما جاءت به السنة الصريحة
أن يدعي على النبي صلى الله عليه وسلم أنه فعل أمرا ظاهرا
أن يكون الحديث باطلا في نفسه
أن يكون كلامه لا يشبه كلام الأنبياء
أن يكون في الحديث تاريخ كذا وكذا
أن يكون الحديث بوصف الأطباء والطرقية أشبه وأليق
أحاديث العقل كلها كذب
الأحاديث التي يذكر فيها الخضر وحياته كلها كذب
أن يكون الحديث مما تقوم الشواهد الصحيحة على بطلانه
مخالفة الحديث صريح القرآن
ما وقع فيه الغلط من حديث أبي هريرة
الحديث الذي يروى في الصخرة
أحاديث صلوات الأيام والليالي
أحاديث صلاة ليلة النصف من شعبان
ركاكة ألفاظ الحديث وسماجتها
أحاديث ذم الحبشة والسودان كلها كذب
أحاديث ذم الترك وأحاديث ذم الخصيان وأحاديث ذم المماليك
ما يقترن بالحديث من القرائن التي يعلم بها أنه باطل
جوامع وضوابط كلية في هذا الباب
أحاديث اتخاذ الدجاج
أحاديث ذم الأولاد كلها كذب
أحاديث التواريخ المستقبلة
أحاديث الاكتحال يوم عاشوراء
ذكر فضائل السور
مما وضعه جهلة المنتسبين إلى السنة في فضائل الصديق
ما وضعه الرافضة في فضائل علي
ما وضعه بعض جهلة أهل السنة في فضائل معاوية
ما وضعه الكذابون في مناقب أبي حنيفة والشافعي
الأحاديث في ذم معاوية
كل حديث فيه أن الإيمان لا يزيد ولا ينقص فكذب مختلق
كل حديث في التنشيف بعد الوضوء فإنه لا يصح
تقدير أقل الحيض بثلاثة أيام
الأحاديث الباطلة
أحاديث اتخاذ السراري
أحاديث فضائل الأزهار
أحاديث الحناء
أحاديث «لا يدخل الجنة ولد زنا»
حديث «ليس لفاسق غيبة»
أحاديث المنع من رفع اليدين في الصلاة
حديث «أن الناس يوم القيامة يدعون بأمهاتهم»
حديث «حضر رسول الله صلى الله عليه وسلم مجلسا للفقراء»
سئلت عن حديث «لا مهدي إلا عيسى ابن مريم»""".split('\n')


def words(text):
    return re.findall(r'[\u0621-\u064A]+', re.sub(r'[\u064B-\u0652\u0670\u0640]', '', text))


def read(name):
    body = (SRC / name).read_text(encoding='utf8').split('#META#Header#End#')[1]
    body = body.replace('\n~~', ' ').replace('\u200d', '').replace('</span>', '')
    return re.sub(r'\s*\bms\d+', '', body)


def page_numbers(body, plates=()):
    """Page number of each marker; every run of unnumbered markers must fit its gap exactly."""
    pages = [int(p) for p in PAGE.findall(body)]
    first = next(i for i, p in enumerate(pages) if p)
    page = pages[first] - first
    for i, printed in enumerate(pages):
        while page in plates:
            page += 1
        assert printed in (0, page), (printed, page)
        pages[i] = page
        page += 1
    return pages


def lines_with_pages(body, plates=()):
    """(kind, text, page, follows a page break); a page's marker stands at its end."""
    pages, seen, broke = page_numbers(body, plates), 0, False
    for raw in body.split('\n'):
        marks = PAGE.findall(raw)
        text = PAGE.sub('', raw)
        kind = 'head' if text.startswith('###') else 'para'
        text = re.sub(r'\s+', ' ', re.sub(r'^(?:### \||#)', '', text)).strip()
        if text:
            yield kind, text, pages[min(seen, len(pages) - 1)], broke
            broke = False
        if marks:
            seen += len(marks)
            broke = True


def verse(text):
    return ' ... ' in text


def write(book, chapters, pages, source_words):
    out = [w for c in chapters for w in c.pop('head', []) + words(' '.join(c['paragraphs']))]
    assert out == source_words, next((i, a, b) for i, (a, b) in enumerate(zip(out, source_words)) if a != b)
    for c in chapters:
        assert c['paragraphs'], c['title']
        c['paragraphs'] = ['## $$$ ' + p for p in c['paragraphs']]  # the reader's own mark: keep each one apart
        assert not re.search(r'[A-Za-z~|<>_*]', c['title'] + ' '.join(c['paragraphs'])), c['title']
    volume = {'volume': 1, 'title': book['title'], 'pageCount': pages, 'chaptersCount': len(chapters)}
    payload = json.dumps({**volume, 'chapters': chapters}, ensure_ascii=False, separators=(',', ':'))
    size = round(len(payload.encode()) / 1000)
    index = {**book, 'totalVolumes': 1, 'totalChapters': len(chapters), 'totalPages': pages,
             'volumes': [{**volume, 'sizeKb': size, 'firstChapter': chapters[0]['title']}]}
    folder = OUT / book['id']
    folder.mkdir(parents=True, exist_ok=True)
    (folder / 'vol-01.json').write_text(payload, encoding='utf8', newline='\n')
    (folder / 'index.json').write_text(json.dumps(index, ensure_ascii=False, indent=1) + '\n', encoding='utf8', newline='\n')
    lengths = [sum(map(len, c['paragraphs'])) for c in chapters]
    print(book['id'], len(chapters), 'chapters', pages, 'pages', size, 'KB, longest', max(lengths), 'shortest', min(lengths))


def manar():
    body = read('manar.txt')
    source = words(PAGE.sub('', FASL.sub('', body)))
    body = FASL.sub(lambda m: f'\n### |@{m[1]}\n', body)
    chapters, number = [], ''
    pending = []
    for kind, text, page, broke in lines_with_pages(body, MANAR_PLATES):
        if kind == 'head':
            if text.startswith('@'):
                assert int(text[1:]) == len(chapters) + 1
                chapters.append({'title': MANAR_TITLES[len(chapters)], 'page': page, 'paragraphs': pending})
                pending = []
            elif text not in ('', '|'):
                assert re.fullmatch(r'\d+-', text), text
                number = text + ' '
            continue
        text = re.sub(r'^(?:ر(304)-|(209|239|294)) ', lambda m: f'{m[1] or m[2]}- ', text)
        target = chapters[-1]['paragraphs'] if chapters else pending
        if target and broke and not number and not target[-1].endswith(END) and not verse(target[-1]):
            target[-1] += ' ' + text
        else:
            target.append(number + text)
        number = ''
    source.remove('ر')  # «ر304-», a slip in the file's numbering
    assert len(chapters) == len(MANAR_TITLES)
    for c in chapters:
        assert ' '.join(words(c['title'])) in ' '.join(words(' '.join(c['paragraphs']))), c['title']
    write({'id': 'al-manar-al-munif', 'title': 'المنار المنيف في الصحيح والضعيف', 'shortTitle': 'المنار المنيف',
           'author': 'ابن قيم الجوزية (ت 751هـ)', 'category': 'أحاديث منتشرة لا تصح',
           'source': 'مكتب المطبوعات الإسلامية، حلب — تحقيق عبد الفتاح أبو غدة',
           'edition': 'الطبعة الأولى، 1390هـ - 1970م'}, chapters, 137, source)


def maqalat():
    body = read('maqalat.txt')
    source = words(PAGE.sub('', body))
    chapters = [{'title': 'مقدمة المؤلف', 'page': 1, 'paragraphs': []}]
    heads, size = [], 0
    for kind, text, page, _ in lines_with_pages(body):
        if kind == 'head':
            heads.append((text, page))
            continue
        paragraphs = chapters[-1]['paragraphs']
        joined = paragraphs and not paragraphs[-1].endswith(END) and not verse(paragraphs[-1]) and not heads
        topic = re.match(r'و?((?:اختلفت|اختلفوا|اختلف|هذا ذكر) .+)', text)
        title = re.split(r'[:،.]| وهم | على (?:\S+ )?(?:مقال|أقاويل|فرق)', topic[1])[0].split(' ') if topic else []
        if len(title) < 4 or {'ذلك', 'بينهم', 'فقال'} & set(title[:4]):
            topic = None  # says too little to be a title; the next topic opens the chapter
        if heads:
            title = ' - '.join(h for h, _ in heads)
            chapters.append({'title': title, 'page': heads[0][1], 'paragraphs': [], 'head': words(title)})
            heads, size = [], 0
        elif topic and not joined and size > 3500:
            title = ' '.join(title[:12]) + (' …' if len(title) > 12 else '')
            chapters.append({'title': title, 'page': page, 'paragraphs': []})
            joined, size = False, 0
        paragraphs = chapters[-1]['paragraphs']
        if joined:
            paragraphs[-1] += ' ' + text
        else:
            paragraphs.append(text)
        size += len(text)
    write({'id': 'maqalat-al-islamiyyin', 'title': 'مقالات الإسلاميين واختلاف المصلين', 'shortTitle': 'مقالات الإسلاميين',
           'author': 'أبو الحسن الأشعري (ت 324هـ)', 'category': 'الفرق',
           'source': 'دار فرانز شتاينر، فيسبادن — تصحيح هلموت ريتر',
           'edition': 'الطبعة الثالثة، 1400هـ - 1980م'}, chapters, 611, source)


manar()
maqalat()
